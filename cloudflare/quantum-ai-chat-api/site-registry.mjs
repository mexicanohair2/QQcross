const SITE_REGISTRY = Object.freeze([
  Object.freeze({ id:"wikipedia-ru", label:"Википедия", category:"reference", domain:"ru.wikipedia.org", readerHosts:Object.freeze(["ru.wikipedia.org"]), homeUrl:"https://ru.wikipedia.org/" }),
  Object.freeze({ id:"wiktionary-ru", label:"Викисловарь", category:"reference", domain:"ru.wiktionary.org", readerHosts:Object.freeze(["ru.wiktionary.org"]), homeUrl:"https://ru.wiktionary.org/" }),
  Object.freeze({ id:"gramota-ru", label:"Грамота.ру", category:"reference", domain:"gramota.ru", readerHosts:Object.freeze(["gramota.ru","www.gramota.ru"]), homeUrl:"https://gramota.ru/" }),
  Object.freeze({ id:"big-encyclopedia", label:"Большая российская энциклопедия", category:"reference", domain:"bigenc.ru", readerHosts:Object.freeze(["bigenc.ru","www.bigenc.ru"]), homeUrl:"https://bigenc.ru/" }),
  Object.freeze({ id:"khan-academy", label:"Khan Academy", category:"learning", domain:"khanacademy.org", readerHosts:Object.freeze(["khanacademy.org","www.khanacademy.org"]), homeUrl:"https://www.khanacademy.org/" }),
  Object.freeze({ id:"resh-school", label:"Российская электронная школа", category:"learning", domain:"resh.edu.ru", readerHosts:Object.freeze(["resh.edu.ru"]), homeUrl:"https://resh.edu.ru/" }),
  Object.freeze({ id:"internet-urok", label:"ИнтернетУрок", category:"learning", domain:"interneturok.ru", readerHosts:Object.freeze(["interneturok.ru","www.interneturok.ru"]), homeUrl:"https://interneturok.ru/" }),
  Object.freeze({ id:"stepik", label:"Stepik", category:"learning", domain:"stepik.org", readerHosts:Object.freeze(["stepik.org","www.stepik.org"]), homeUrl:"https://stepik.org/" }),
  Object.freeze({ id:"phet", label:"PhET", category:"learning", domain:"phet.colorado.edu", readerHosts:Object.freeze(["phet.colorado.edu"]), homeUrl:"https://phet.colorado.edu/" }),
  Object.freeze({ id:"openstax", label:"OpenStax", category:"learning", domain:"openstax.org", readerHosts:Object.freeze(["openstax.org","www.openstax.org"]), homeUrl:"https://openstax.org/" }),
  Object.freeze({ id:"britannica", label:"Britannica", category:"reference", domain:"britannica.com", readerHosts:Object.freeze(["britannica.com","www.britannica.com"]), homeUrl:"https://www.britannica.com/" }),
  Object.freeze({ id:"nasa", label:"NASA", category:"science", domain:"nasa.gov", readerHosts:Object.freeze(["nasa.gov","www.nasa.gov"]), homeUrl:"https://www.nasa.gov/" }),
  Object.freeze({ id:"mdn", label:"MDN", category:"technology", domain:"developer.mozilla.org", readerHosts:Object.freeze(["developer.mozilla.org"]), homeUrl:"https://developer.mozilla.org/" }),
  Object.freeze({ id:"python-docs", label:"Python Docs", category:"technology", domain:"docs.python.org", readerHosts:Object.freeze(["docs.python.org"]), homeUrl:"https://docs.python.org/3/" }),
  Object.freeze({ id:"github-docs", label:"GitHub Docs", category:"technology", domain:"docs.github.com", readerHosts:Object.freeze(["docs.github.com"]), homeUrl:"https://docs.github.com/" })
]);

const SITE_BY_ID = new Map(SITE_REGISTRY.map((site) => [site.id, site]));

export function getBuiltInSites() {
  return SITE_REGISTRY.map((site) => ({ ...site, readerHosts: [...site.readerHosts] }));
}

export function getBuiltInSite(siteId) {
  const site = SITE_BY_ID.get(siteId);
  return site ? { ...site, readerHosts: [...site.readerHosts] } : null;
}

/**
 * Resolve client-supplied site IDs against the server-owned allowlist.
 * An empty list means global search. Arbitrary domains are never accepted.
 */
export function resolveSiteScopes(siteIds) {
  if (siteIds === undefined || siteIds === null) return [];
  if (!Array.isArray(siteIds) || siteIds.length > SITE_REGISTRY.length) {
    throw new TypeError("Invalid built-in site selection.");
  }

  const resolved = [];
  const seen = new Set();
  for (const id of siteIds) {
    if (typeof id !== "string" || !SITE_BY_ID.has(id)) {
      throw new TypeError("Unknown built-in site ID.");
    }
    if (seen.has(id)) continue;
    seen.add(id);
    const site = SITE_BY_ID.get(id);
    resolved.push({
      id: site.id,
      domain: site.domain,
      category: site.category
    });
  }
  return resolved;
}
