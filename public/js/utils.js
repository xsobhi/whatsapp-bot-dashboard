// --- UTILS ---
const $ = (id) => document.getElementById(id);
const create = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
};

// --- NPROGRESS ---
if (typeof NProgress !== 'undefined') {
    NProgress.configure({ showSpinner: true, minimum: 0.1 });
    NProgress.start();
    window.addEventListener('load', () => NProgress.done());
    window.addEventListener('beforeunload', () => NProgress.start());
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
        NProgress.start();
        try { return await originalFetch(...args); } 
        catch (error) { throw error; } 
        finally { NProgress.done(); }
    };
}

// --- THEME ---
const themeToggle = $('theme-toggle');
const htmlEl = document.documentElement;
const savedTheme = localStorage.getItem('theme') || 'dark';

if (savedTheme === 'dark') htmlEl.classList.add('dark');
else htmlEl.classList.remove('dark');

if (themeToggle) {
    themeToggle.addEventListener('click', () => {
        htmlEl.classList.toggle('dark');
        localStorage.setItem('theme', htmlEl.classList.contains('dark') ? 'dark' : 'light');
    });
}