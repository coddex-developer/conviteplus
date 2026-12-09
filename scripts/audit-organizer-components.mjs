// Synthetic presentation fixtures only: no database, backend, hydration or provider calls.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(path.join(root, 'package.json'));
const ts = req('typescript'), React = req('react'), { renderToStaticMarkup } = req('react-dom/server');
const cache = new Map();
function load(file) { if (cache.has(file))
    return cache.get(file).exports; const source = fs.readFileSync(file, 'utf8'); const code = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; const mod = { exports: {} }; cache.set(file, mod); Function('require', 'module', 'exports', code)(name => { if (name.endsWith('.css'))
    return {}; if (name === 'next/navigation')
    return { useRouter: () => ({ push() { }, replace() { }, refresh() { } }), usePathname: () => '/organizador/eventos', useSearchParams: () => new URLSearchParams() }; if (name.startsWith('@/') || name.startsWith('.')) {
    const base = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
    const candidate = [base, base + '.tsx', base + '.ts', base + '/index.ts'].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
    return load(candidate);
} return req(name); }, mod, mod.exports); return mod.exports; }
(async () => {
    const { compile } = req('@tailwindcss/node'), { Scanner } = req('@tailwindcss/oxide');
    const scanner = new Scanner({ sources: [{ base: root, pattern: '{app,components,features}/**/*.{ts,tsx}', negated: false }] });
    const compiler = await compile('@import "./app/globals.css";\n@import "./components/ui/foundation/foundation.css";\n@import "./components/ui/app-theme.css";\n@import "./components/ui/controls.css";', { base: root, onDependency: () => { } });
    const css = compiler.build(scanner.scan());
    const { OrganizerEventsManager } = load(path.join(root, 'components/organizer/organizer-events-manager.tsx'));
    const { OrganizerEventReport } = load(path.join(root, 'components/organizer/organizer-event-report.tsx'));
    const { OrganizerFinancialOverview } = load(path.join(root, 'components/organizer/organizer-financial-overview.tsx'));
    const { EventNextSteps } = load(path.join(root, 'components/organizer/event-next-steps.tsx'));
    const { AppPage } = load(path.join(root, 'components/ui/app-surfaces.tsx'));
    const { PageHeader } = load(path.join(root, 'components/ui/page-header.tsx'));
    const id = '670000000000000000000001';
    const events = [{ _id: id, eventName: 'Encontro de famílias e amigos', dateOfEvent: '2027-06-12', timeOfEvent: '16:00', addressOfEvent: 'Espaço Jardim', city: 'São Paulo', state: 'SP', image: '', published: true, stats: { total: 120, confirmedPeople: 87, pending: 22 } }, { _id: '670000000000000000000002', eventName: 'Uma nova celebração', dateOfEvent: '2027-09-10', timeOfEvent: '19:00', addressOfEvent: 'Casa das Flores', city: 'Curitiba', state: 'PR', image: '', published: false, stats: { total: 0, confirmedPeople: 0, pending: 0 } }, { _id: '670000000000000000000003', eventName: 'Festival de música independente', dateOfEvent: '2027-12-15', timeOfEvent: '18:00', addressOfEvent: 'Centro Cultural', city: 'Belo Horizonte', state: 'MG', image: '', published: true, ticketingMode: true, stats: { total: 250, confirmedPeople: 210, pending: 40 } }];
    const fixtures = [
        { name: 'eventos', view: React.createElement(OrganizerEventsManager, { events, filters: { q: '', etapa: 'todos', modalidade: 'todos', archived: false }, total: 35, nextCursor: id }) },
        { name: 'proximo-passo', view: React.createElement(AppPage, { as: 'section', className: 'space-y-5' }, React.createElement(PageHeader, { title: 'Uma nova celebração', description: 'Visão geral do evento' }), React.createElement(EventNextSteps, { input: { id, ticket: false, archived: false, ended: false, publication: 'draft', detailsReady: true, coverReady: false } })) },
        { name: 'relatorio', view: React.createElement(OrganizerEventReport, { data: { id, eventName: 'Festival de música independente', dateOfEvent: '2026-01-15', timeOfEvent: '18:00', ticket: true, ended: true, archived: false, counts: { issued: 40, used: 170, reserved: 5, cancelled: 8 }, companions: 0, total: 223, minDate: '2026-12-09' } }) },
        { name: 'recebimentos', view: React.createElement(AppPage, { as: 'section', className: 'space-y-5' }, React.createElement(PageHeader, { title: 'Recebimentos', description: 'Acompanhe valores, pedidos e a conta que recebe suas vendas.' }), React.createElement(OrganizerFinancialOverview, { testMode: true, totals: { approvedGross: 123456, net: 105000, released: 70000, pending: 35000, commission: 9876, providerFees: 8400, refunds: 4500, disputes: 10000, review: 2, unknown: 3, missingFees: 1 } })) }
    ];
    const out = process.env.ORGANIZER_PREVIEW_OUTPUT || path.join(root, 'test-results', 'organizer-components');
    fs.mkdirSync(out, { recursive: true });
    const { chromium } = req('playwright-core');
    const browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}), headless: true, args: ['--no-sandbox'] });
    const reports = [];
    for (const fixture of fixtures)
        for (const width of [320, 1440])
            for (const theme of ['light', 'dark']) {
                const markup = renderToStaticMarkup(React.createElement('div', { className: 'cp-foundation-scope cp-app-theme', 'data-cp-theme': theme, 'data-theme': theme }, React.createElement('div', { className: 'app-scope min-h-dvh bg-app-canvas text-app-ink' }, React.createElement('main', { className: 'mx-auto max-w-6xl space-y-5 p-4 sm:p-7' }, fixture.view))));
                const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce' });
                await page.setContent('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Organizador — revisão isolada</title><style>:root{--font-sans:Arial,sans-serif;--font-heading:Arial,sans-serif}body{margin:0;font-family:var(--font-sans)}' + css + '</style></head><body>' + markup + '</body></html>');
                await page.addScriptTag({ path: req.resolve('axe-core/axe.min.js') });
                const audit = await page.evaluate(async () => ({ violations: (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map(v => ({ id: v.id, impact: v.impact, targets: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })), width: document.documentElement.scrollWidth, viewport: innerWidth, styles: [...document.querySelectorAll('body,.cp-foundation-scope,main,header,h1')].map(el => ({ tag: el.tagName, bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color, canvas: getComputedStyle(el).getPropertyValue('--app-canvas'), opacity: getComputedStyle(el).opacity, rect: el.getBoundingClientRect().toJSON(), before: getComputedStyle(el, '::before').backgroundImage, after: getComputedStyle(el, '::after').backgroundImage })) }));
                const name = 'organizador-' + fixture.name + '-' + width + '-' + theme;
                await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
                reports.push({ name, ...audit });
                await page.close();
            }
    await browser.close();
    fs.writeFileSync(path.join(out, 'visual-review.json'), JSON.stringify({ kind: 'Isolated rendering of actual components with synthetic presentation data; not a full Next/Mongo journey', reports }, null, 2));
    const failures = reports.filter(report => report.violations.length > 0 || report.width > report.viewport);
    console.log(JSON.stringify({ captures: reports.length, failures: failures.map(report => report.name), output: out }));
    if (failures.length)
        process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
