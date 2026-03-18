
const puppeteer = require('puppeteer');
const axios = require('axios');
const cheerio = require('cheerio');
const { createObjectCsvWriter } = require('csv-writer');
const fs = require('fs');

// ─────────────────────────────────────────────
// CONFIGURATION
// ─────────────────────────────────────────────

const MARKETS = [
    // PRIORITY CITIES (RE-RUN to find deeper leads)
    { city: 'Paris 75', query: 'Paris 75, France', country: 'France', lang: 'FR' },
    { city: 'Lyon',     query: 'Lyon, France',     country: 'France', lang: 'FR' },
    { city: 'Brussels', query: 'Bruxelles, Belgium', country: 'Belgium', lang: 'BE' },
    { city: 'Marseille',  query: 'Marseille, France',   country: 'France',      lang: 'FR' },
    
    // NEW CITIES
    { city: 'Strasbourg', query: 'Strasbourg, France', country: 'France', lang: 'FR' },
    { city: 'Montpellier', query: 'Montpellier, France', country: 'France', lang: 'FR' },
    { city: 'Nice', query: 'Nice, France', country: 'France', lang: 'FR' },
    { city: 'Rennes', query: 'Rennes, France', country: 'France', lang: 'FR' },
    { city: 'Reims', query: 'Reims, France', country: 'France', lang: 'FR' },
    { city: 'Saint-Étienne', query: 'Saint-Étienne, France', country: 'France', lang: 'FR' },
    { city: 'Le Havre', query: 'Le Havre, France', country: 'France', lang: 'FR' },
    { city: 'Toulon', query: 'Toulon, France', country: 'France', lang: 'FR' },
    { city: 'Grenoble', query: 'Grenoble, France', country: 'France', lang: 'FR' },
    { city: 'Dijon', query: 'Dijon, France', country: 'France', lang: 'FR' },
    { city: 'Angers', query: 'Angers, France', country: 'France', lang: 'FR' },
    { city: 'Nîmes', query: 'Nîmes, France', country: 'France', lang: 'FR' },
    { city: 'Villeurbanne', query: 'Villeurbanne, France', country: 'France', lang: 'FR' },
    { city: 'Clermont-Ferrand', query: 'Clermont-Ferrand, France', country: 'France', lang: 'FR' },
    { city: 'Le Mans', query: 'Le Mans, France', country: 'France', lang: 'FR' },
    { city: 'Aix-en-Provence', query: 'Aix-en-Provence, France', country: 'France', lang: 'FR' },
    { city: 'Brest', query: 'Brest, France', country: 'France', lang: 'FR' },
    { city: 'Tours', query: 'Tours, France', country: 'France', lang: 'FR' },
    { city: 'Amiens', query: 'Amiens, France', country: 'France', lang: 'FR' },
    { city: 'Limoges', query: 'Limoges, France', country: 'France', lang: 'FR' },
    { city: 'Annecy', query: 'Annecy, France', country: 'France', lang: 'FR' },
    { city: 'Perpignan', query: 'Perpignan, France', country: 'France', lang: 'FR' },
    { city: 'Metz', query: 'Metz, France', country: 'France', lang: 'FR' },
    { city: 'Besançon', query: 'Besançon, France', country: 'France', lang: 'FR' },
    { city: 'Orléans', query: 'Orléans, France', country: 'France', lang: 'FR' },
    { city: 'Rouen', query: 'Rouen, France', country: 'France', lang: 'FR' },
    { city: 'Caen', query: 'Caen, France', country: 'France', lang: 'FR' },
    { city: 'Nancy', query: 'Nancy, France', country: 'France', lang: 'FR' },

    // More Switzerland/Belgium/Lux
    { city: 'Geneva',     query: 'Genève, Switzerland', country: 'Switzerland', lang: 'CH' },
    { city: 'Lausanne',   query: 'Lausanne, Switzerland', country: 'Switzerland', lang: 'CH' },
    { city: 'Luxembourg', query: 'Luxembourg City, Luxembourg', country: 'Luxembourg', lang: 'LU' },
    { city: 'Antwerp', query: 'Antwerpen, Belgium', country: 'Belgium', lang: 'BE' },
    { city: 'Ghent', query: 'Gent, Belgium', country: 'Belgium', lang: 'BE' },
    { city: 'Liege', query: 'Liège, Belgium', country: 'Belgium', lang: 'BE' },
    { city: 'Charleroi', query: 'Charleroi, Belgium', country: 'Belgium', lang: 'BE' },
];

const CATEGORIES = [
    'barbershop',
    'hair salon',
    'restaurant',
    'cleaning service',
    'dental clinic',
    'physiotherapy clinic',
    'auto repair shop',
    'accountant',
    'mortgage broker',
    'real estate agency',
    'nail salon',
    'tattoo studio',
    'personal trainer',
    'wedding planner',
    'catering service',
];

const MIN_LEADS_PER_CITY = 50; 
const MAX_BUSINESSES_PER_SEARCH = 60; // Deep search for score 5
const SCORE_FILTER = 5; // Focus exclusively on Score 5 leads as requested

// ─────────────────────────────────────────────
// PITCH ANGLES (in French, per score)
// ─────────────────────────────────────────────

function getFrenchPitch(score, businessName) {
    const name = businessName || 'votre entreprise';
    switch (score) {
        case 5:
            return `Bonjour, j'ai remarqué que "${name}" n'a aucun site web. Chaque jour, des clients potentiels vous cherchent en ligne et choisissent un concurrent qui a un site. Je peux créer votre vitrine digitale en moins d'une semaine pour capturer ces leads perdus.`;
        case 4:
            return `Bonjour, le site web de "${name}" est soit cassé, soit indisponible. Un visiteur qui tombe sur une page d'erreur part immédiatement chez la concurrence. Je peux vous remettre en ligne rapidement avec un site moderne et professionnel.`;
        case 3:
            return `Bonjour, j'ai analysé le site de "${name}" et j'ai constaté qu'il n'est pas adapté aux mobiles ou manque de HTTPS. Plus de 60% des recherches locales se font sur mobile. Un site modernisé vous apportera plus de clients et améliorera votre référencement Google.`;
        default:
            return '';
    }
}

// ─────────────────────────────────────────────
// BUDGET ESTIMATION (in CAD)
// ─────────────────────────────────────────────

function getBudgetCAD(score) {
    switch (score) {
        case 5: return '600$ - 900$ CAD';
        case 4: return '500$ - 800$ CAD';
        case 3: return '400$ - 700$ CAD';
        default: return 'N/A';
    }
}

// ─────────────────────────────────────────────
// CSV WRITER SETUP
// ─────────────────────────────────────────────

const csvWriter = createObjectCsvWriter({
    path: 'leads.csv',
    header: [
        { id: 'name',          title: 'Business Name'      },
        { id: 'phone',         title: 'Phone'              },
        { id: 'address',       title: 'Address'            },
        { id: 'city',          title: 'City'               },
        { id: 'country',       title: 'Country'            },
        { id: 'rating',        title: 'Rating'             },
        { id: 'reviewCount',   title: 'Review Count'       },
        { id: 'score',         title: 'Score'              },
        { id: 'reason',        title: 'Reason'             },
        { id: 'pitch',         title: 'Pitch angle FR'     },
        { id: 'url',           title: 'Website URL'        },
        { id: 'budget',        title: 'Estimated budget CAD'},
        { id: 'lang',          title: 'Market Language'    },
    ],
    append: fs.existsSync('leads.csv')
});

async function writeLeadToCsv(lead) {
    // If file doesn't exist, csvWriter will create it with header if we use the right config
    // Actually, createObjectCsvWriter with append: true and a header will still write the header if the file is empty/new.
    await csvWriter.writeRecords([lead]);
}

// ─────────────────────────────────────────────
// WEBSITE EVALUATOR
// ─────────────────────────────────────────────

const SOCIAL_OR_BOOKING_DOMAINS = [
    'facebook.com', 'instagram.com', 'setmore.com', 'fresha.com',
    'square.site', 'linktr.ee', 'yelp.com', 'yellowpages.ca',
    'planity.com', 'treatwell.fr', 'treatwell.com', 'treatwell.co.uk',
    'zocdoc.com', 'doctolib.fr', 'booking.com', 'tripadvisor.com',
    'tripadvisor.fr', 'pages.google.com', 'business.site',
    'twitter.com', 'tiktok.com', 'linkedin.com', 'wixsite.com',
];

const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) ' +
    'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';

async function evaluateWebsite(url) {
    if (!url || url.trim() === '' || url === 'No Website') {
        return { score: 5, reason: 'Aucun site web sur Google Maps' };
    }

    const lowerUrl = url.toLowerCase();

    // Check if it's a social media / booking platform instead of a real site
    const isSocialOrBooking = SOCIAL_OR_BOOKING_DOMAINS.some(d => lowerUrl.includes(d));
    if (isSocialOrBooking) {
        return {
            score: 4,
            reason: 'Utilise une page réseaux sociaux ou plateforme de réservation (pas un vrai site)',
        };
    }

    try {
        const hasHttps = lowerUrl.startsWith('https');

        const res = await axios.get(url, {
            timeout: 12000,
            headers: { 'User-Agent': MOBILE_UA },
            maxRedirects: 5,
            validateStatus: status => status < 500, // handle 4xx ourselves
        });

        if (res.status >= 400) {
            return {
                score: 4,
                reason: `Site cassé — HTTP ${res.status}`,
            };
        }

        const $ = cheerio.load(res.data);

        const hasViewport = $('meta[name="viewport"]').length > 0;

        const BOOKING_KEYWORDS_FR = [
            'réserver', 'réservation', 'rendez-vous', 'prendre rdv', 'prendre un rdv',
            'book now', 'booking', 'appointment', 'calendly', 'doctolib',
        ];
        const bodyText = $('body').text().toLowerCase();
        const allHtml = res.data.toLowerCase();
        const hasBooking = BOOKING_KEYWORDS_FR.some(kw => bodyText.includes(kw) || allHtml.includes(kw));

        // Copyright year detection
        const yearMatch = bodyText.match(/©\s*(20\d{2})/);
        const copyrightYear = yearMatch ? parseInt(yearMatch[1]) : new Date().getFullYear();

        const isOutdated = copyrightYear < 2019;
        const noMobile = !hasViewport;

        if (!hasHttps || isOutdated || noMobile) {
            const reasons = [];
            if (!hasHttps) reasons.push('pas de HTTPS');
            if (isOutdated) reasons.push(`copyright ${copyrightYear}`);
            if (noMobile) reasons.push('non responsive mobile');
            return {
                score: 3,
                reason: `Site obsolète: ${reasons.join(', ')}`,
            };
        }

        if (!hasBooking) {
            return {
                score: 2,
                reason: 'Site correct mais sans système de réservation en ligne',
            };
        }

        return { score: 1, reason: 'Bon site web moderne' };

    } catch (err) {
        const errCode = err.code || err.message?.substring(0, 40) || 'UNKNOWN';
        return {
            score: 4,
            reason: `Site mort / erreur réseau: ${errCode}`,
        };
    }
}

// ─────────────────────────────────────────────
// GOOGLE MAPS SCRAPER
// ─────────────────────────────────────────────

async function scrapeBusinessDetails(page) {
    return await page.evaluate(() => {
        // Business name
        const nameEl = document.querySelector('h1.DUwDvf, h1[class*="fontHeadlineLarge"]');
        if (!nameEl) return null;
        const name = nameEl.innerText.trim();

        // Address
        const addressBtn = document.querySelector(
            'button[data-item-id="address"], ' +
            'div[data-item-id="address"], ' +
            '[aria-label*="Adresse"], [aria-label*="Address"]'
        );
        const address = addressBtn ? addressBtn.innerText.trim() : '';

        // Phone
        const phoneBtn = document.querySelector(
            'button[data-item-id^="phone:tel:"], ' +
            '[data-item-id^="phone"], ' +
            '[aria-label*="Téléphone"], [aria-label*="Phone"]'
        );
        const phone = phoneBtn ? phoneBtn.innerText.trim() : '';

        // Website
        const webBtn = document.querySelector(
            'a[data-item-id="authority"], ' +
            'a[aria-label*="Site Web"], ' +
            'a[aria-label*="Website"], ' +
            'a[href*="http"][data-item-id*="web"]'
        );
        const url = webBtn ? webBtn.href || webBtn.getAttribute('href') : '';

        // Rating and review count
        const ratingEl = document.querySelector('div.F7nice span[aria-hidden="true"]');
        const rating = ratingEl ? ratingEl.innerText.trim() : '';

        // Review count
        const reviewEl = document.querySelector('div.F7nice span[aria-label*="avis"], div.F7nice span[aria-label*="review"]');
        let reviewCount = '';
        if (reviewEl) {
            const match = reviewEl.getAttribute('aria-label')?.match(/[\d\s,]+/);
            reviewCount = match ? match[0].replace(/\s/g, '').trim() : '';
        }

        return { name, address, phone, url, rating, reviewCount };
    });
}

async function scrollResultsPanel(page, times = 5) {
    for (let i = 0; i < times; i++) {
        await page.evaluate(() => {
            const panel = document.querySelector('div[role="feed"], div.m6QErb[aria-label]');
            if (panel) panel.scrollTop += 1000;
        });
        await new Promise(r => setTimeout(r, 1500));
    }
}

async function getListingLinks(page) {
    const links = await page.$$eval('a[href*="/maps/place/"]', els =>
        [...new Set(els.map(el => el.href))]
    );
    return links;
}

// ─────────────────────────────────────────────
// SLEEP HELPER
// ─────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ─────────────────────────────────────────────
// MAIN BOT
// ─────────────────────────────────────────────

async function runBot() {
    console.log('\n🤖 Bot de prospection locale — Marchés Francophones');
    console.log('═══════════════════════════════════════════════════════\n');

    let allLeads = [];
    const seenNames = new Set();

    // ─────────────────────────────────────────────
    // LOAD EXISTING LEADS FOR DEDUPLICATION
    // ─────────────────────────────────────────────
    if (fs.existsSync('leads.csv')) {
        console.log('📂 Chargement des leads existants pour éviter les doublons...');
        const content = fs.readFileSync('leads.csv', 'utf-8');
        const lines = content.split('\n');
        for (let i = 1; i < lines.length; i++) {
            const firstComma = lines[i].indexOf(',');
            if (firstComma !== -1) {
                const name = lines[i].substring(0, firstComma).replace(/^"|"$/g, '').toLowerCase().trim();
                if (name) seenNames.add(name);
            }
        }
        console.log(`✅ ${seenNames.size} entreprises déjà connues. On cherche de nouveaux prospects !`);
    }

    const browser = await puppeteer.launch({
        headless: false,
        defaultViewport: null,
        args: [
            '--start-maximized',
            '--lang=fr-FR',
            '--accept-lang=fr-FR,fr',
        ],
    });

    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8' });

    for (const market of MARKETS) {
        console.log(`\n${'═'.repeat(55)}`);
        console.log(`📍 Ville cible : ${market.city} (${market.country})`);
        console.log(`${'═'.repeat(55)}`);

        let cityLeads = [];

        for (const category of CATEGORIES) {
            if (cityLeads.length >= MIN_LEADS_PER_CITY) {
                console.log(`\n✅ Objectif atteint pour ${market.city}: ${cityLeads.length} leads trouvés.`);
                break;
            }

            const searchQuery = `${category} ${market.query}`;
            console.log(`\n🔍 Recherche: "${searchQuery}"`);

            const mapsUrl = `https://www.google.com/maps/search/${encodeURIComponent(searchQuery)}`;
            try {
                await page.goto(mapsUrl, { waitUntil: 'networkidle2', timeout: 30000 });
            } catch (e) {
                console.log(`  ⚠️  Délai dépassé pour la navigation: ${e.message}`);
            }
            await sleep(3000);

            // Handle cookie consent if it appears
            try {
                const acceptBtn = await page.$('button[aria-label*="Tout accepter"], button[aria-label*="Accept all"], form:nth-child(2) button');
                if (acceptBtn) {
                    await acceptBtn.click();
                    await sleep(1500);
                }
            } catch (_) {}

            // Scroll the results panel to load more listings
            await scrollResultsPanel(page, 6);

            let links = await getListingLinks(page);
            links = links.slice(0, MAX_BUSINESSES_PER_SEARCH);
            console.log(`  📋 ${links.length} fiches trouvées. Analyse en cours...`);

            for (let i = 0; i < links.length; i++) {
                const link = links[i];
                try {
                    await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 25000 });
                    await sleep(2500);

                    const details = await scrapeBusinessDetails(page);
                    if (!details || !details.name) continue;

                    // Dedup by name to avoid duplicates across categories
                    const key = details.name.toLowerCase().trim();
                    if (seenNames.has(key)) continue;

                    console.log(`\n  🏢 ${details.name}`);

                    const analysis = await evaluateWebsite(details.url);

                    // Apply SCORE_FILTER if defined
                    if (analysis.score === SCORE_FILTER) {
                        seenNames.add(key);
                        const pitch = getFrenchPitch(analysis.score, details.name);
                        const budget = getBudgetCAD(analysis.score);

                        const lead = {
                            name:        details.name,
                            phone:       details.phone   || 'N/A',
                            address:     details.address || 'N/A',
                            city:        market.city,
                            country:     market.country,
                            rating:      details.rating  || 'N/A',
                            reviewCount: details.reviewCount || 'N/A',
                            score:       analysis.score,
                            reason:      analysis.reason,
                            pitch:       pitch,
                            url:         details.url     || 'Aucun site',
                            budget:      budget,
                            lang:        market.lang,
                        };

                        const scoreEmoji = analysis.score === 5 ? '🔥🔥' : analysis.score === 4 ? '🔥' : '⚠️';
                        console.log(`  ${scoreEmoji} LEAD [Score: ${lead.score}] → ${lead.reason}`);
                        cityLeads.push(lead);
                        allLeads.push(lead);
                        await writeLeadToCsv(lead);
                    } else {
                        console.log(`  ❌ Ignoré [Score: ${analysis.score}] → ${analysis.reason}`);
                    }

                } catch (err) {
                    console.log(`  ⚠️  Erreur sur la fiche: ${err.message?.substring(0, 60)}`);
                }
            }

            console.log(`\n  📊 Leads pour ${market.city} jusqu'ici: ${cityLeads.length}/${MIN_LEADS_PER_CITY}`);
        }

        console.log(`\n🏁 ${market.city}: ${cityLeads.length} leads qualifiés trouvés.`);
    }

    await browser.close();

    // Sort: score DESC, then reviewCount DESC
    allLeads.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const ra = parseInt(String(a.reviewCount).replace(/\D/g, '')) || 0;
        const rb = parseInt(String(b.reviewCount).replace(/\D/g, '')) || 0;
        return rb - ra;
    });

    console.log(`\n${'═'.repeat(55)}`);
    console.log(`💾 TOTAL LEADS QUALIFIÉS: ${allLeads.length}`);
    console.log(`   Score 5 (🔥🔥 Pas de site)  : ${allLeads.filter(l => l.score === 5).length}`);
    console.log(`   Score 4 (🔥  Site cassé)     : ${allLeads.filter(l => l.score === 4).length}`);
    console.log(`   Score 3 (⚠️   Site obsolète)  : ${allLeads.filter(l => l.score === 3).length}`);
    console.log(`${'═'.repeat(55)}`);
    console.log('\nFichier leads.csv mis à jour en temps réel.');

    console.log('🎉 Terminé ! Consultez leads.csv dans votre dossier.');
}

runBot().catch(err => {
    console.error('Erreur fatale du bot:', err);
    process.exit(1);
});
