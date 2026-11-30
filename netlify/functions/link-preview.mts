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
  // IPv4 private ranges (10.x, 172.16-31.x, 192.168.x, 169.254.x)
  if (/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    return true;
  }
  return false;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string | null {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(
        `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
        'i'
      ),
      new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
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
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1]) : null;
}

function extractPriceFromJsonLd(html: string): number | null {
  const scripts = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of scripts) {
    const raw = m[1];
    const priceMatch = raw.match(/"price"\s*:\s*"?(\d+(?:[.,]\d{1,2})?)"?/i);
    if (priceMatch?.[1]) {
      const parsed = Number(priceMatch[1].replace(',', '.'));
      if (!Number.isNaN(parsed) && parsed > 0 && parsed < 50000) {
        return Math.round(parsed * 100) / 100;
      }
    }
  }
  return null;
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

  if (!['http:', 'https:'].includes(parsedTarget.protocol) || isPrivateHostname(parsedTarget.hostname)) {
    return Response.json({ error: 'URL non autorisée.' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    const res = await fetch(parsedTarget.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; NoelEnFamillePreview/1.0; +https://noel-bultel.netlify.app)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'fr-FR,fr;q=0.9',
      },
    });

    if (!res.ok) {
      return Response.json(
        { title: null, image_url: null, price: null, domain: parsedTarget.hostname.replace(/^www\./, '') },
        { status: 200 }
      );
    }

    const text = (await res.text()).slice(0, 220_000);

    const rawTitle =
      extractMetaContent(text, ['og:title', 'twitter:title']) ?? extractTitleTag(text);
    let rawImage = extractMetaContent(text, ['og:image', 'og:image:secure_url', 'twitter:image']);
    if (rawImage) {
      try {
        rawImage = new URL(rawImage, parsedTarget.toString()).toString();
      } catch {
        rawImage = null;
      }
    }

    const metaPriceRaw = extractMetaContent(text, [
      'product:price:amount',
      'og:price:amount',
      'price',
    ]);
    let price: number | null = null;
    if (metaPriceRaw) {
      const parsed = Number(metaPriceRaw.replace(',', '.').replace(/[^\d.]/g, ''));
      if (!Number.isNaN(parsed) && parsed > 0 && parsed < 50000) {
        price = Math.round(parsed * 100) / 100;
      }
    }
    if (price === null) {
      price = extractPriceFromJsonLd(text);
    }

    return Response.json(
      {
        title: rawTitle ? rawTitle.slice(0, 140) : null,
        image_url: rawImage,
        price,
        domain: parsedTarget.hostname.replace(/^www\./, ''),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=3600',
        },
      }
    );
  } catch {
    return Response.json(
      {
        title: null,
        image_url: null,
        price: null,
        domain: parsedTarget.hostname.replace(/^www\./, ''),
      },
      { status: 200 }
    );
  } finally {
    clearTimeout(timeout);
  }
};
