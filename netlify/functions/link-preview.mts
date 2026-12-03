function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    return true;
  }
  return false;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&euro;/gi, '€')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateAtWord(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,;:\-–—]+$/, '')}…`;
}

function cleanProductTitle(raw: string | null, domain: string): string | null {
  if (!raw) return null;
  let title = decodeHtmlEntities(raw);
  const brandRoot = domain.split('.')[0]?.toLowerCase() ?? '';

  // Supprime les préfixes courants ("Amazon.fr : ", "Fnac.com - ", etc.)
  title = title.replace(/^(?:amazon\.[a-z.]+|fnac(?:\.com)?|cdiscount|boulanger|darty|decathlon)\s*[:|\-–—]\s*/i, '');

  // Découpe sur les séparateurs classiques de fin de titre (" | Boutique", " - Site", " : Catégorie")
  const segments = title
    .split(/\s+(?:\||::|—|–)\s+|\s+:\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length > 1) {
    const filtered = segments.filter((seg) => {
      const lower = seg.toLowerCase();
      if (brandRoot && lower.includes(brandRoot) && seg.length < 35) return false;
      if (/^(accueil|boutique|livraison|cuisine et maison|high-tech|vêtements|mode|sports?)$/i.test(lower)) {
        return false;
      }
      return true;
    });
    title = filtered[0] ?? segments[0];
  }

  // Supprime aussi un suffixe " - NomDeBoutique" court en fin de chaîne
  if (brandRoot) {
    const suffixRegex = new RegExp(`\\s+-\\s+[^-]{0,28}${brandRoot}[^-]{0,12}$`, 'i');
    title = title.replace(suffixRegex, '').trim();
  }

  // Raccourcit proprement si le titre produit reste très long (ex. fiches Amazon)
  if (title.length > 85) {
    const commaCut = title.split(/\s*,\s*/)[0];
    if (commaCut && commaCut.length >= 22 && commaCut.length <= 85) {
      title = commaCut;
    } else {
      title = truncateAtWord(title, 85);
    }
  }

  return title.trim() || null;
}

function cleanDescription(raw: string | null, title: string | null): string | null {
  if (!raw) return null;
  let desc = decodeHtmlEntities(raw);

  // Supprime les accroches SEO génériques inutiles
  desc = desc
    .replace(/^Achetez\s+/i, '')
    .replace(/\s*:\s*Amazon\.fr\s*:.*$/i, '')
    .replace(/Livraison\s+(?:gratuite|offerte|rapide)[^.!?]*[.!?]?/gi, '')
    .replace(/Retours?\s+gratuits?[^.!?]*[.!?]?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!desc || desc.length < 12) return null;
  if (title && desc.toLowerCase() === title.toLowerCase()) return null;

  return truncateAtWord(desc, 175);
}

function extractMetaContent(html: string, keys: string[]): string | null {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(
        `<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
        'i'
      ),
      new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]*>`,
        'i'
      ),
    ];
    for (const regex of patterns) {
      const match = html.match(regex);
      if (match?.[1]) {
        return decodeHtmlEntities(match[1]);
      }
    }
  }
  return null;
}

function extractTitleTag(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1]) : null;
}

function parsePositivePrice(val: unknown): number | null {
  if (typeof val === 'number') {
    if (!Number.isNaN(val) && val > 0 && val < 50000) return Math.round(val * 100) / 100;
    return null;
  }
  if (typeof val === 'string') {
    const normalized = val
      .replace(/\u00a0|\u202f|\s/g, '')
      .replace(',', '.')
      .replace(/[^\d.]/g, '');
    if (!normalized) return null;
    const num = Number(normalized);
    if (!Number.isNaN(num) && num > 0 && num < 50000) return Math.round(num * 100) / 100;
  }
  return null;
}

function findProductInJsonLd(node: unknown): {
  title?: string;
  description?: string;
  image?: string;
  price?: number;
} | null {
  if (!node || typeof node !== 'object') return null;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findProductInJsonLd(item);
      if (found) return found;
    }
    return null;
  }

  const obj = node as Record<string, unknown>;
  const rawType = obj['@type'];
  const types = Array.isArray(rawType) ? rawType : rawType ? [rawType] : [];
  const isProduct = types.some(
    (t) => typeof t === 'string' && /product|offer/i.test(t)
  );

  if (isProduct) {
    let price: number | undefined;
    const offers = obj.offers;
    const offerList = Array.isArray(offers) ? offers : offers ? [offers] : [obj];
    for (const offer of offerList) {
      if (offer && typeof offer === 'object') {
        const o = offer as Record<string, unknown>;
        const candidate =
          parsePositivePrice(o.price) ??
          parsePositivePrice(o.lowPrice) ??
          parsePositivePrice((o.priceSpecification as Record<string, unknown> | undefined)?.price);
        if (candidate !== null) {
          price = candidate;
          break;
        }
      }
    }

    let image: string | undefined;
    if (typeof obj.image === 'string') {
      image = obj.image;
    } else if (Array.isArray(obj.image) && typeof obj.image[0] === 'string') {
      image = obj.image[0];
    } else if (obj.image && typeof obj.image === 'object') {
      const imgObj = obj.image as Record<string, unknown>;
      if (typeof imgObj.url === 'string') image = imgObj.url;
    }

    return {
      title: typeof obj.name === 'string' ? obj.name : undefined,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      image,
      price,
    };
  }

  if (obj['@graph']) {
    return findProductInJsonLd(obj['@graph']);
  }

  return null;
}

function extractFromJsonLd(html: string): {
  title?: string;
  description?: string;
  image?: string;
  price?: number;
} {
  const scripts = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const product = findProductInJsonLd(parsed);
      if (product && (product.price || product.title || product.image)) {
        return product;
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return {};
}

function extractFallbackPrice(html: string): number | null {
  // 1. Amazon.fr : <span class="a-offscreen">49,99 €</span> ou a-price-whole + a-price-fraction
  const amazonOffscreen = html.match(
    /class=["'][^"']*a-offscreen[^"']*["'][^>]*>\s*(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:€|&euro;)/i
  );
  const amazonOffscreenPrice = parsePositivePrice(amazonOffscreen?.[1]);
  if (amazonOffscreenPrice !== null) return amazonOffscreenPrice;

  const amazonSplit = html.match(
    /class=["'][^"']*a-price-whole[^"']*["'][^>]*>\s*(\d{1,5})[\s\S]{0,120}?class=["'][^"']*a-price-fraction[^"']*["'][^>]*>\s*(\d{2})/i
  );
  if (amazonSplit?.[1] && amazonSplit?.[2]) {
    const combined = parsePositivePrice(`${amazonSplit[1]}.${amazonSplit[2]}`);
    if (combined !== null) return combined;
  }

  // 2. Attributs microdata / data-price / JSON e-commerce (__NEXT_DATA__, Shopify, PrestaShop...)
  const structuredPatterns = [
    /itemprop=["']price["'][^>]+content=["']([\d\s.,]+)["']/i,
    /content=["']([\d\s.,]+)["'][^>]+itemprop=["']price["']/i,
    /data-(?:product-|sale-|current-)?price=["']([\d\s.,]+)["']/i,
    /"(?:finalPrice|currentPrice|sellingPrice|salePrice|priceAmount|displayPrice|formattedPrice)"\s*:\s*"?([\d\s.,]+)/i,
    /"price"\s*:\s*"?(\d{1,5}(?:[.,]\d{1,2})?)"?/i,
  ];
  for (const regex of structuredPatterns) {
    const match = html.match(regex);
    const parsed = parsePositivePrice(match?.[1]);
    if (parsed !== null) return parsed;
  }

  // 3. Format européen dans le texte visible en évitant les frais de port / promos
  const euroMatches = html.matchAll(
    /(.{0,32})(?:(\d{1,4}(?:[.,]\d{2})?)\s*(?:€|&euro;)|(?:€|&euro;|EUR)\s*(\d{1,4}(?:[.,]\d{2})?))/gi
  );
  for (const m of euroMatches) {
    const context = (m[1] ?? '').toLowerCase();
    if (/livraison|dès|offert|économi|remise|réduction|gratuit|port/.test(context)) {
      continue;
    }
    const parsed = parsePositivePrice(m[2] ?? m[3]);
    if (parsed !== null && parsed >= 2) return parsed;
  }

  return null;
}

function isGenericBlockedTitle(title: string | null): boolean {
  if (!title) return true;
  const lower = title.toLowerCase().trim();
  if (lower.length < 3) return true;
  return /^(amazon(?:\.[a-z.]+)?|robot check|sorry!? something went wrong|just a moment|access denied|attention required|403|404|503|page introuvable|fnac(?:\.com)?)$/i.test(
    lower
  );
}

function extractTitleFromUrlSlug(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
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
    const dpIndex = segments.findIndex(
      (s) => s.toLowerCase() === 'dp' || s.toLowerCase() === 'gp'
    );
    if (dpIndex > 0) {
      candidate = segments[dpIndex - 1];
    }

    if (!candidate) {
      const descriptive = segments.filter((seg) => {
        const lower = seg.toLowerCase().replace(/\.(html?|php|aspx?)$/i, '');
        if (lower.length < 4) return false;
        if (
          /^(fr|en|p|pd|dp|gp|product|products|produit|produits|item|items|article|shop|boutique|catalogue|d|ref)$/i.test(
            lower
          )
        ) {
          return false;
        }
        if (/^[a-z0-9]{8,14}$/i.test(lower) && !lower.includes('-')) return false;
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
      .replace(/[-_](?:p|ref|id)?\d{5,}$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 4) return null;
    const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    return truncateAtWord(capitalized, 85);
  } catch {
    return null;
  }
}

async function resolveShortlinkRedirects(initialUrl: URL, signal: AbortSignal): Promise<URL> {
  const shortHosts = /^(?:amzn\.eu|amzn\.to|a\.co|bit\.ly|tinyurl\.com|t\.co)$/i;
  let current = initialUrl;

  if (!shortHosts.test(current.hostname)) {
    return current;
  }

  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(current.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'fr-FR,fr;q=0.9',
      },
    });

    const location = res.headers.get('location');
    if (!location) break;

    const next = new URL(location, current.toString());
    if (!['http:', 'https:'].includes(next.protocol) || isPrivateHostname(next.hostname)) {
      break;
    }
    current = next;
    if (res.status < 300 || res.status >= 400) break;
  }

  return current;
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Méthode non autorisée.' }, { status: 405 });
  }

  const reqUrl = new URL(req.url);
  const targetRaw = reqUrl.searchParams.get('url')?.trim();
  if (!targetRaw) {
    return Response.json({ error: 'Paramètre url manquant.' }, { status: 400 });
  }

  let parsedTarget: URL;
  try {
    const normalized = /^https?:\/\//i.test(targetRaw) ? targetRaw : `https://${targetRaw}`;
    parsedTarget = new URL(normalized);
  } catch {
    return Response.json({ error: 'URL invalide.' }, { status: 400 });
  }

  if (
    !['http:', 'https:'].includes(parsedTarget.protocol) ||
    isPrivateHostname(parsedTarget.hostname)
  ) {
    return Response.json({ error: 'URL non autorisée.' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  let resolvedUrl = parsedTarget;
  try {
    resolvedUrl = await resolveShortlinkRedirects(parsedTarget, controller.signal);
  } catch {
    resolvedUrl = parsedTarget;
  }

  const domain = resolvedUrl.hostname.replace(/^www\./, '');
  const slugFallbackTitle = extractTitleFromUrlSlug(resolvedUrl.toString());

  try {
    const res = await fetch(resolvedUrl.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.5',
      },
    });

    const finalUrl = res.url || resolvedUrl.toString();
    const finalDomain = (() => {
      try {
        return new URL(finalUrl).hostname.replace(/^www\./, '');
      } catch {
        return domain;
      }
    })();
    const finalSlugTitle = extractTitleFromUrlSlug(finalUrl) ?? slugFallbackTitle;

    if (!res.ok) {
      return Response.json(
        {
          title: finalSlugTitle,
          description: null,
          image_url: null,
          price: null,
          domain: finalDomain,
          resolved_url: finalUrl,
        },
        { status: 200 }
      );
    }

    const html = (await res.text()).slice(0, 1_200_000);
    const jsonLd = extractFromJsonLd(html);

    const rawTitle =
      jsonLd.title ??
      extractMetaContent(html, ['og:title', 'twitter:title']) ??
      extractTitleTag(html);
    const cleanedHtmlTitle = cleanProductTitle(rawTitle, finalDomain);
    const title = isGenericBlockedTitle(cleanedHtmlTitle) ? finalSlugTitle : cleanedHtmlTitle;

    const rawDescription =
      jsonLd.description ??
      extractMetaContent(html, ['og:description', 'twitter:description', 'description']);
    const description = cleanDescription(rawDescription, title);

    let imageUrl =
      jsonLd.image ??
      extractMetaContent(html, ['og:image', 'og:image:secure_url', 'twitter:image']);
    if (imageUrl) {
      try {
        imageUrl = new URL(imageUrl, finalUrl).toString();
      } catch {
        imageUrl = null;
      }
    }

    const metaPrice = parsePositivePrice(
      extractMetaContent(html, ['product:price:amount', 'og:price:amount', 'price'])
    );
    const price = jsonLd.price ?? metaPrice ?? extractFallbackPrice(html);

    return Response.json(
      {
        title,
        description,
        image_url: imageUrl,
        price,
        domain: finalDomain,
        resolved_url: finalUrl,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=1800',
        },
      }
    );
  } catch {
    return Response.json(
      {
        title: slugFallbackTitle,
        description: null,
        image_url: null,
        price: null,
        domain,
        resolved_url: resolvedUrl.toString(),
      },
      { status: 200 }
    );
  } finally {
    clearTimeout(timeout);
  }
};
