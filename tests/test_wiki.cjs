/* Exercise section routing and concept navigation without loading the solver. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
class Element {
  constructor() { this.handlers = {}; this.attributes = {}; this.children = []; this.style = {}; this.value = ''; }
  setAttribute(key, value) { this.attributes[key] = value; }
  removeAttribute(key) { delete this.attributes[key]; }
  get firstElementChild() { return this.children[0]; }
  querySelectorAll(selector) { return this.svgNodes || this.children.flatMap(child => child.querySelectorAll(selector)); }
  querySelector(selector) { return selector === 'title' ? this.title : null; }
  getAttribute(key) { return key === 'href' ? this.href : this.attributes[key]; }
  addEventListener(key, handler) { this.handlers[key] = handler; }
  replaceChildren(...children) { this.children = children; this.textContent = ''; }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
  scrollTo(x, y) { this.scroll = [x, y]; }
  fire(type, fields = {}) {
    const event = {preventDefault() { this.prevented = true; }, ...fields};
    this.handlers[type](event);
    return event;
  }
}
class GraphParser {
  parseFromString(markup) {
    const svg = new Element(); svg.localName='svg'; svg.markup=markup;
    svg.svgNodes=[...markup.matchAll(/<g id="node\d+" class="node">([\s\S]*?)<\/g>/g)].map(([,group])=>{
      const node=new Element();node.title=new Element();node.title.textContent=group.match(/<title>([^<]+)<\/title>/)[1];return node;
    });
    return {documentElement:svg};
  }
}
const ids = ['algorithm-page','wiki-page','page-switch','wiki-search','wiki-search-status','wiki-article-title','wiki-article-description','wiki-article-math','wiki-article-relations','wiki-graph-selected','wiki-graph-title','wiki-graph-section','wiki-prerequisites','wiki-dependents','definitions','wiki-dependency-graph','wiki-zoom-label','wiki-zoom-in','wiki-zoom-out','wiki-zoom-reset','wiki-graph-viewport'];
const sourceHtml = fs.readFileSync(path.join(root, 'web/index.html'), 'utf8');
assert.doesNotMatch(sourceHtml, /id="(?:algorithm-tab|wiki-tab|wiki-run)"|class="page-navigation"/, 'Section switching is confined to the header button');
const nodes = new Map(ids.map(id => [id, new Element()]));
const embeddedGraph = locale => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, `web/wiki/cad-dependencies${locale==='en-US'?'':'.'+locale}.svg`)).toString('base64');
nodes.get('wiki-dependency-graph').setAttribute('data-graph-en-us', embeddedGraph('en-US'));
for (const locale of ['zh-CN','de-DE','ru-RU','ja-JP']) nodes.get('wiki-dependency-graph').setAttribute(`data-graph-${locale.toLowerCase()}`, embeddedGraph(locale));
const get = id => { assert.ok(nodes.has(id), `Unexpected DOM access: ${id}`); return nodes.get(id); };
const listeners = {}, rendered = [];
let resizeCount = 0;
const context = {
  document: {getElementById: get, createElement: () => new Element(), importNode:element=>element, documentElement:{lang:'en-US',dataset:{theme:'light'}}},
  atob, TextDecoder, DOMParser:GraphParser, fetch() { throw Error('Standalone graphs must not use fetch'); },
  location: {hash: ''}, Event: class {constructor(type) {this.type = type;}},
  addEventListener(type, fn) { listeners[type] = fn; },
  dispatchEvent(event) { if (event.type === 'resize') resizeCount++; },
  SemiZeroMath: {render(element, latex) {rendered.push(latex); element.textContent = latex;}},
};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, 'web/ui/i18n.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'web/ui/wiki.js'), 'utf8'), context);
const topics = context.SemiZeroWikiTopics;
const mermaid = fs.readFileSync(path.join(root, 'docs/cad-dependencies.md'), 'utf8');
const expectedEdges = [...mermaid.matchAll(/^    (\w+) --> (\w+)$/gm)].map(([,a,b]) => `${a} -> ${b}`).sort();
const actualEdges = Array.from(topics).flatMap(topic => Array.from(topic.prerequisites, id => `${id} -> ${topic.id}`)).sort();
assert.equal(topics.length, 25);
assert.deepEqual(actualEdges, expectedEdges, 'Wiki prerequisites match the Mermaid source');
function xmlText(value) {
  return value.replace(/&#(\d+);/g, (_,number) => String.fromCodePoint(Number(number)))
    .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
}
for (const locale of context.SemiZeroI18n.locales) {
  const suffix = locale === 'en-US' ? '' : `.${locale}`;
  const svg = fs.readFileSync(path.join(root, `web/wiki/cad-dependencies${suffix}.svg`), 'utf8');
  const groups = [...svg.matchAll(/<g id="node\d+" class="node">([\s\S]*?)<\/g>/g)];
  assert.equal(groups.length, topics.length, `Graph node count: ${locale}`);
  for (const [,group] of groups) {
    const id = group.match(/<title>([^<]+)<\/title>/)[1];
    const topic = topics.find(topic => topic.id === id);
    assert.ok(topic, `Graph topic: ${id}`);
    const label = [...group.matchAll(/<text\b[^>]*>(.*?)<\/text>/g)].map(([,text])=>xmlText(text)).join('');
    assert.equal(label.replace(/\s/g,''), context.SemiZeroI18n.t(topic.title,locale).replace(/\s/g,''), `Graph label: ${locale} ${id}`);
  }
  const graphEdges = [...svg.matchAll(/<g id="edge\d+" class="edge">\s*<title>(.*?)<\/title>/g)].map(([,text])=>xmlText(text).replace('->',' -> ')).sort();
  assert.deepEqual(graphEdges, expectedEdges, `Graph dependencies: ${locale}`);
}
const katex = {}; vm.createContext(katex);
vm.runInContext(fs.readFileSync(path.join(root, 'web/vendor/katex.min.js'), 'utf8'), katex);
for (const topic of topics) if (topic.latex) katex.katex.renderToString(topic.latex, {throwOnError:true});
assert.equal(get('algorithm-page').hidden, false);
assert.equal(get('wiki-page').hidden, true);
get('page-switch').fire('click');
assert.equal(context.location.hash, '#wiki/cad');
assert.equal(get('algorithm-page').hidden, true);
assert.equal(get('wiki-dependency-graph').querySelectorAll('g.node').length, 25);
assert.match(get('wiki-article-title').textContent, /^CAD:/);
assert.equal(get('wiki-prerequisites').children.length, 3);
assert.equal(get('page-switch').getAttribute('aria-controls'), 'algorithm-page');
const graphNode = id => get('wiki-dependency-graph').querySelectorAll('g.node').find(node=>node.getAttribute('data-topic')===id);
const matchingGraphNodes = () => get('wiki-dependency-graph').querySelectorAll('g.node').filter(node=>node.getAttribute('data-search-match')==='true');
const selectedGraphNode = () => get('wiki-dependency-graph').querySelectorAll('g.node').filter(node=>node.getAttribute('aria-pressed')==='true');
assert.equal(graphNode('sturm').getAttribute('role'),'button');
assert.equal(graphNode('sturm').getAttribute('tabindex'),'0');
graphNode('sturm').fire('click');
assert.equal(context.location.hash,'#wiki/sturm');assert.match(get('wiki-article-title').textContent,/^Sturm/);
assert.deepEqual(selectedGraphNode().map(node=>node.getAttribute('data-topic')),['sturm']);
graphNode('division').fire('keydown',{key:'Enter'});
assert.equal(context.location.hash,'#wiki/division');assert.equal(graphNode('division').getAttribute('data-selected'),'true');
assert.ok(graphNode('cells').fire('keydown',{key:' '}).prevented);
assert.equal(context.location.hash,'#wiki/cells');
context.location.hash='#wiki/sturm';listeners.hashchange();
assert.equal(graphNode('sturm').getAttribute('data-selected'),'true','History updates the graph selection');
assert.doesNotMatch(sourceHtml, /wiki-topic-list|wiki-index/, 'The graph is the sole topic navigator');
get('wiki-search').value = 'STURM'; get('wiki-search').fire('input');
assert.equal(matchingGraphNodes().length, 1);
get('wiki-search').fire('keydown',{key:'Enter'});
assert.equal(graphNode('sturm').focused,true);assert.equal(graphNode('sturm').scrolled,true);
assert.equal(context.location.hash, '#wiki/sturm');
assert.equal(get('wiki-prerequisites').children.length, 3);
get('wiki-prerequisites').children[0].fire('click');
assert.equal(context.location.hash, '#wiki/division');
context.location.hash = '#wiki/sturm'; listeners.hashchange();
assert.match(get('wiki-article-title').textContent, /^Sturm/);
get('wiki-search').value = 'no such concept'; get('wiki-search').fire('input');
assert.equal(matchingGraphNodes().length, 0);
assert.match(get('wiki-search-status').textContent, /No matching topics/);
get('page-switch').fire('click');
assert.equal(get('wiki-page').hidden, true);
assert.equal(resizeCount, 1);
assert.equal(get('page-switch').getAttribute('aria-controls'), 'wiki-page');
get('page-switch').fire('click');
assert.equal(context.location.hash, '#wiki/sturm', 'The selected article survives switching views');
assert.equal(get('wiki-search').value, 'no such concept', 'Search survives switching views');
context.location.hash = '#definitions'; listeners.hashchange();
assert.equal(get('definitions').open, true);
context.location.hash = '#scope'; listeners.hashchange();
assert.equal(get('algorithm-page').hidden, false);
context.location.hash = '#wiki/unknown'; listeners.hashchange();
assert.match(get('wiki-article-title').textContent, /^CAD:/);
assert.equal(get('wiki-zoom-out').disabled, true);
for (let i=0; i<10; i++) get('wiki-zoom-in').fire('click');
assert.equal(get('wiki-dependency-graph').style.width, '400%');
assert.equal(get('wiki-zoom-in').disabled, true);
get('wiki-zoom-reset').fire('click');
assert.equal(get('wiki-zoom-label').textContent, '100%');
assert.deepEqual(get('wiki-graph-viewport').scroll, [0,0]);
// Refresh the same article when locale changes, including while Wiki is hidden.
get('wiki-search').value = '';
context.location.hash = '#wiki/cells'; listeners.hashchange();
get('wiki-zoom-in').fire('click');
for (const locale of context.SemiZeroI18n.locales) {
  const t = key => context.SemiZeroI18n.t(key, locale);
  context.document.documentElement.lang = locale;
  context.SemiZeroWiki.render();
  const topic = topics.find(topic => topic.id === 'cells');
  assert.equal(get('wiki-article-title').textContent, t(topic.title));
  assert.equal(get('wiki-article-description').textContent, t(topic.description));
  assert.equal(get('page-switch').textContent, t('Open Algorithm'));
  assert.equal(get('wiki-dependency-graph').querySelectorAll('g.node').length, 25);
  assert.equal(get('wiki-zoom-label').textContent, '150%');
  assert.equal(context.location.hash, '#wiki/cells');
  const suffix = locale === 'en-US' ? '' : `.${locale}`;
  for (const theme of ['dark','light']) {
    context.document.documentElement.dataset.theme = theme;
    context.SemiZeroWiki.renderGraph();
    const svg = get('wiki-dependency-graph').firstElementChild;
    assert.equal(svg.getAttribute('data-theme'), theme, `Explicit graph palette: ${locale} ${theme}`);
    assert.equal(svg.markup, fs.readFileSync(path.join(root, `web/wiki/cad-dependencies${suffix}.svg`), 'utf8'));
    const active = svg.svgNodes.filter(node=>node.getAttribute('aria-pressed')==='true');
    assert.equal(active.length,1);assert.equal(active[0].getAttribute('data-topic'),'cells');
    assert.equal(get('wiki-zoom-label').textContent, '150%');
    assert.equal(context.location.hash, '#wiki/cells');
  }
  for (const topic of topics) {
    for (const key of [topic.title,topic.description]) {
      if (locale !== 'en-US') assert.notEqual(t(key), key, `Missing Wiki translation: ${locale} ${key}`);
    }
  }
  get('wiki-search').value = t(topic.title);
  get('wiki-search').fire('input');
  assert.equal(matchingGraphNodes().length, 1, `Search localized titles: ${locale}`);
  get('wiki-search').value = topic.title;
  get('wiki-search').fire('input');
  assert.equal(matchingGraphNodes().length, 1, `Search English titles: ${locale}`);
  get('wiki-search').value = '';
}
get('page-switch').fire('click');
context.document.documentElement.lang = 'zh-CN';
context.SemiZeroWiki.render();
assert.equal(get('page-switch').textContent, context.SemiZeroI18n.t('Open Wiki','zh-CN'));
get('page-switch').fire('click');
assert.equal(context.location.hash, '#wiki/cells');
assert.equal(get('wiki-article-title').textContent, context.SemiZeroI18n.t(topics.find(topic=>topic.id==='cells').title,'zh-CN'));
(async()=>{
  const sourceNodes = new Map(ids.map(id => [id, new Element()]));
  const sourceGet = id => sourceNodes.get(id);
  const requests = new Map();
  sourceGet('wiki-dependency-graph').setAttribute('data-graph-en-us', 'wiki/cad-dependencies.svg');
  for (const locale of ['zh-CN','de-DE','ru-RU','ja-JP']) sourceGet('wiki-dependency-graph').setAttribute(`data-graph-${locale.toLowerCase()}`, `wiki/cad-dependencies.${locale}.svg`);
  const sourceContext = {
    ...context,
    document:{getElementById:sourceGet,createElement:()=>new Element(),importNode:element=>element,documentElement:{lang:'en-US',dataset:{theme:'light'}}},
    location:{hash:'#algorithm'},
    fetch(url) {assert.ok(!requests.has(url));return new Promise(resolve=>requests.set(url, resolve));},
  };
  sourceContext.window=sourceContext;
  vm.createContext(sourceContext);
  vm.runInContext(fs.readFileSync(path.join(root,'web/ui/wiki.js'),'utf8'),sourceContext);
  sourceContext.document.documentElement.lang='zh-CN';sourceContext.SemiZeroWiki.render();
  sourceContext.document.documentElement.dataset.theme='dark';sourceContext.SemiZeroWiki.renderGraph();
  assert.equal(requests.size,2,'Pending source requests are shared across theme changes');
  const respond = url => requests.get(url)({ok:true,text:async()=>fs.readFileSync(path.join(root,'web',url),'utf8')});
  respond('wiki/cad-dependencies.zh-CN.svg');await new Promise(setImmediate);
  const darkImage=sourceGet('wiki-dependency-graph').firstElementChild;
  assert.equal(darkImage.getAttribute('data-theme'),'dark');
  respond('wiki/cad-dependencies.svg');await new Promise(setImmediate);
  assert.equal(sourceGet('wiki-dependency-graph').firstElementChild,darkImage,'An older language request cannot overwrite the current theme and language');
  sourceContext.document.documentElement.dataset.theme='light';sourceContext.SemiZeroWiki.renderGraph();
  assert.equal(sourceGet('wiki-dependency-graph').firstElementChild.getAttribute('data-theme'),'light');
  assert.equal(requests.size,2,'Loaded source SVGs are reused without another request');

  const themeButton=new Element(),themes=[];
  const themeContext={
    document:{documentElement:{setAttribute(name,value){themes.push(value);}},querySelector:()=>({})},
    SemiZeroWiki:{renderGraph(){assert.equal(themes.length,refreshes+1);refreshes++;}},
  };
  let refreshes=0;
  vm.createContext(themeContext);
  vm.runInContext(fs.readFileSync(path.join(root,'web/ui/theme.js'),'utf8'),themeContext);
  themeContext.SemiZeroTheme.mount(themeButton,key=>key);
  themeButton.fire('click');themeButton.fire('click');
  assert.deepEqual(themes,['light','dark','light']);assert.equal(refreshes,3,'Theme application explicitly refreshes the graph');
  console.log('Graph navigation, search, node selection and five locales passed; graph themes are explicit, standalone rendering uses no fetch, source requests are cached and race-safe, and theme toggles refresh SVGs.');
})().catch(error=>{console.error(error);process.exitCode=1;});
