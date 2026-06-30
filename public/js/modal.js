// --- MODAL ---
const modal = $('group-modal');
const backdrop = $('modal-backdrop');
const panel = $('modal-panel');
const modalList = $('modal-list');
let modalCallback = null;

function toggleModal(show) {
    if(!modal) return;
    if (show) {
        modal.classList.remove('hidden');
        setTimeout(() => {
            backdrop.classList.remove('opacity-0', 'pointer-events-none');
            panel.classList.remove('opacity-0', 'translate-y-4', 'sm:translate-y-0', 'sm:scale-95', 'pointer-events-none');
        }, 10);
    } else {
        backdrop.classList.add('opacity-0', 'pointer-events-none');
        panel.classList.add('opacity-0', 'translate-y-4', 'sm:translate-y-0', 'sm:scale-95', 'pointer-events-none');
        setTimeout(() => modal.classList.add('hidden'), 300);
    }
}

if ($('modal-close')) $('modal-close').addEventListener('click', () => toggleModal(false));
if ($('modal-search')) $('modal-search').addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    modalList.querySelectorAll('button').forEach(btn => {
        const txt = btn.textContent.toLowerCase();
        btn.style.display = txt.includes(term) ? 'block' : 'none';
    });
});

window.openGroupSelector = async (callback) => {
    modalCallback = callback;
    if (modalList) modalList.innerHTML = `<div class="text-center text-gray-500 py-4 text-sm">${t('loading_groups')}</div>`;
    toggleModal(true);

    try {
        const res = await fetch('/api/whatsapp-groups');
        const groups = await res.json();
        
        modalList.innerHTML = '';
        
        const allBtn = create(`<button class="w-full text-left px-4 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-primary font-bold text-sm transition-colors mb-1">${t('all_groups_wildcard')}</button>`);
        allBtn.onclick = () => { modalCallback('*'); toggleModal(false); };
        modalList.appendChild(allBtn);

        groups.forEach(g => {
            const btn = create(`<button class="w-full text-left px-4 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 text-sm transition-colors truncate">${g.name}</button>`);
            btn.onclick = () => { modalCallback(g.name); toggleModal(false); };
            modalList.appendChild(btn);
        });
    } catch (e) {
        modalList.innerHTML = `<div class="text-red-500 text-center text-sm">${t('failed_load_groups')}</div>`;
    }
};