export interface ParsedSharedInput {
  url: string;
  extractedTitle: string | null;
  extractedPrice: number | null;
}

const URL_IN_TEXT_REGEX = /https?:\/\/[^\s<>()]+/i;

function cleanSharedPrefix(text: string): string {
  return text
    .replace(
      /^(?:regarde\s+(?:ce\s+produit|ça)|j'ai\s+trouvé\s+(?:ça|ceci)|découvre|voici)\s*[:\-–—]?\s*/i,
      ''
    )
    .replace(/\s*[:\-–—|]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateClean(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,;:\-–—]+$/, '')}…`;
}

/**
 * Méthode 1 : Analyse un texte collé depuis le bouton "Partager" d'une appli mobile
 * (ex: "Moulin à café manuel Timemore https://amzn.eu/d/xyz" ou "Écharpe 45 € https://...").
 */
export function parseSharedProductInput(rawInput: string): ParsedSharedInput {
  const trimmed = rawInput.trim();
  const urlMatch = trimmed.match(URL_IN_TEXT_REGEX);
  if (!urlMatch) {
    return { url: trimmed, extractedTitle: null, extractedPrice: null };
  }

  const rawUrl = urlMatch[0].replace(/[.,;!?)]+$/, '');
  const surrounding = trimmed.replace(urlMatch[0], ' ').replace(/\s+/g, ' ').trim();

  if (!surrounding || surrounding.length < 3) {
    return { url: rawUrl, extractedTitle: null, extractedPrice: null };
  }

  // Détecte un éventuel prix dans le texte partagé (ex: "49,90 €")
  let extractedPrice: number | null = null;
  const priceMatch = surrounding.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*€/);
  if (priceMatch?.[1]) {
    const parsed = Number(priceMatch[1].replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed > 0 && parsed < 50000) {
      extractedPrice = Math.round(parsed * 100) / 100;
    }
  }

  const withoutPrice = priceMatch
    ? surrounding.replace(priceMatch[0], ' ')
    : surrounding;
  const cleanedTitle = cleanSharedPrefix(withoutPrice);

  return {
    url: rawUrl,
    extractedTitle: cleanedTitle.length >= 3 ? truncateClean(cleanedTitle, 85) : null,
    extractedPrice,
  };
}

/**
 * Méthode 2 : Extrait un titre produit lisible directement depuis le slug de l'URL
 * (utile quand Amazon, Fnac, etc. bloquent la requête serveur).
 */
export function extractTitleFromUrlSlug(rawUrl: string): string | null {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(normalized);
    const segments = parsed.pathname
      .split('/')
      .map((s) => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      })
      .filter(Boolean);

    if (segments.length === 0) return null;

    let candidate: string | null = null;

    // Cas Amazon : /<Nom-Du-Produit>/dp/B0XXXX ou /<Nom-Du-Produit>/gp/product/...
    const dpIndex = segments.findIndex((s) => s.toLowerCase() === 'dp' || s.toLowerCase() === 'gp');
    if (dpIndex > 0) {
      candidate = segments[dpIndex - 1];
    }

    // Cas général e-commerce : prend le segment descriptif le plus long (hors codes/IDs purs)
    if (!candidate) {
      const descriptive = segments.filter((seg) => {
        const lower = seg.toLowerCase().replace(/\.(html?|php|aspx?)$/i, '');
        if (lower.length < 4) return false;
        if (/^(fr|en|p|pd|dp|gp|product|products|produit|produits|item|items|article|shop|boutique|catalogue|d|ref)$/i.test(lower)) {
          return false;
        }
        if (/^[a-z0-9]{8,14}$/i.test(lower) && !lower.includes('-')) return false; // ASIN / short ID
        if (/^\d+$/.test(lower)) return false;
        return lower.includes('-') || lower.includes('_') || lower.length >= 8;
      });

      if (descriptive.length > 0) {
        candidate = descriptive.sort((a, b) => b.length - a.length)[0];
      }
    }

    if (!candidate) return null;

    const cleaned = candidate
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/[-_](?:p|ref|id)?\d{5,}$/i, '') // supprime l'ID numérique en fin de slug
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 4) return null;

    const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    return truncateClean(capitalized, 80);
  } catch {
    return null;
  }
}
