import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const site = 'https://busca-games.vercel.app';
const catalog = 'https://api-buscagames.duckdns.org/api/games';
const igdb = 'https://images.igdb.com/igdb/image/upload';
const logo = new URL('../frontend/public/buscagames-icon.png', import.meta.url);

const escapeHtml = (text) => text.replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function gamePage(html, game, id) {
  const title = `${game.title} — BuscaGames`;
  const description = (game.summary || game.description || `Veja a ficha de ${game.title} no BuscaGames.`)
    .trim().slice(0, 220);
  const cover = /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_cover_big\/(co[a-z0-9]+)\.jpg$/.exec(game.cover)?.[1];
  const image = cover ? `${site}/social/game/${cover}.jpg` : `${site}/BuscaGames.png`;
  const alt = cover ? `Capa de ${game.title} com o ícone do BuscaGames` : 'Logo BuscaGames';
  const openGraph = Object.entries({ title, description, image, 'image:alt': alt, url: `${site}/jogo/${id}` })
    .map(([key, value]) => `<meta property="og:${key}" content="${escapeHtml(value)}" />`);
  const twitter = Object.entries({ title, description, image, 'image:alt': alt })
    .map(([key, value]) => `<meta name="twitter:${key}" content="${escapeHtml(value)}" />`);

  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, (_, start, end) => start + escapeHtml(description) + end)
    .replace(/<meta\s+(?:property="og:(?:title|description|image(?::alt)?)"|(?:name|property)="twitter:(?:title|description|image)")\s+content="[^"]*"\s*\/>\s*/g, '')
    .replace('</head>', () => `${[...openGraph, ...twitter].join('\n    ')}\n  </head>`);
}

async function shareImage(cover, res, head) {
  try {
    const response = await fetch(`${igdb}/t_cover_big_2x/${cover}.jpg`, {
      signal: AbortSignal.timeout(3500),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`IGDB: ${response.status}`);
    const image = Buffer.from(await response.arrayBuffer());
    const mark = await sharp(await readFile(logo)).resize(72, 72).png().toBuffer();
    const jpeg = await sharp(image)
      .resize(600, 800, { fit: 'contain', background: '#0b0a12' })
      .composite([{ input: mark, top: 710, left: 510 }])
      .jpeg({ quality: 87 })
      .toBuffer();
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Content-Length': jpeg.length,
      'Cache-Control': 'public, max-age=86400, s-maxage=604800',
    });
    res.end(head ? undefined : jpeg);
  } catch {
    res.writeHead(302, { Location: `${site}/BuscaGames.png`, 'Cache-Control': 'no-store' });
    res.end();
  }
}

export default async function handler(req, res) {
  const head = req.method === 'HEAD';
  if (req.method !== 'GET' && !head) {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }

  const params = new URL(req.url, site).searchParams;
  const cover = params.get('cover');
  if (/^co[a-z0-9]{1,28}$/.test(cover)) return shareImage(cover, res, head);

  const id = params.get('id');
  const template = await readFile(new URL('../frontend/dist/index.html', import.meta.url), 'utf8');
  let html = template;
  let cacheControl = 'no-store';
  if (/^igdb-\d{1,15}$/.test(id)) {
    try {
      const response = await fetch(`${catalog}/${id}?preview=1`, { signal: AbortSignal.timeout(2500) });
      if (response.ok) {
        const game = await response.json();
        if (game.id === id && game.title) {
          html = gamePage(template, game, id);
          cacheControl = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';
        }
      }
    } catch {
      // O React ainda pode abrir a ficha quando a consulta da prévia falha.
    }
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cacheControl });
  res.end(head ? undefined : html);
}
