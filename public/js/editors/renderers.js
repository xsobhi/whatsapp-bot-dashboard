// --- RENDERERS ---

// Helper
function getVisualContainer() {
    return document.getElementById('visual-editor');
}

// 1. Excluded Members
function renderExcluded(members) {
    const visualContainer = getVisualContainer();
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const wrapper = create(`<div class="space-y-4"></div>`);
    const header = create(`
        <div class="flex gap-2 sticky top-0 bg-gray-50 dark:bg-dark-bg z-10 py-2">
            <div class="relative flex-1">
                <i class="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 rtl:right-3 rtl:left-auto"></i>
                <input type="text" id="member-search" class="w-full pl-10 rtl:pr-10 rtl:pl-4 pr-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-dark-card text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="${t('search_placeholder')}">
            </div>
            <button class="bg-primary text-white px-4 py-2 rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2 text-sm font-medium whitespace-nowrap" id="add-member-btn">
                <i class="ri-user-add-line"></i> <span class="hidden sm:inline">${t('add_member')}</span>
            </button>
        </div>
    `);
    wrapper.appendChild(header);

    const listContainer = create(`<div class="space-y-2"></div>`);
    wrapper.appendChild(listContainer);
    visualContainer.appendChild(wrapper);

    function renderItems(filter = '') {
        listContainer.innerHTML = '';
        members.forEach((mem, idx) => {
            const displayName = mem.name || mem.number || 'Unknown';
            const searchStr = (mem.name + mem.number).toLowerCase();
            const commonGroups = mem.groups || [];
            
            if (filter && !searchStr.includes(filter.toLowerCase())) return;

            const item = create(`
                <div class="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden shadow-sm transition-all">
                    <div class="p-3 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" onclick="this.nextElementSibling.classList.toggle('hidden')">
                        <div class="flex items-center gap-3 overflow-hidden">
                            <div class="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-primary flex-shrink-0">
                                <i class="ri-user-line"></i>
                            </div>
                            <div class="truncate">
                                <h4 class="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">${displayName}</h4>
                                <div class="flex items-center gap-2 overflow-hidden">
                                    <p class="text-xs text-gray-500 dark:text-gray-400 font-mono truncate">${mem.number || 'No Number'}</p>
                                    <div class="flex gap-1 overflow-hidden main-tags-area">
                                        ${commonGroups.slice(0, 2).map(g => `<span class="px-1.5 py-0.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-[9px] rounded border border-blue-100 dark:border-blue-800/20 whitespace-nowrap">${g}</span>`).join('')}
                                        ${commonGroups.length > 2 ? `<span class="text-[9px] text-gray-400">+${commonGroups.length - 2}</span>` : ''}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="flex items-center gap-2">
                            <i class="ri-arrow-down-s-line text-gray-400"></i>
                        </div>
                    </div>
                    <div class="hidden p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-slate-800/20">
                        <div class="space-y-3">
                            <div>
                                <label class="block text-xs font-medium text-gray-500 uppercase mb-1">${t('phone_number')}</label>
                                <div class="flex gap-2">
                                    <input type="text" class="flex-1 bg-white dark:bg-dark-bg border border-gray-300 dark:border-gray-600 rounded px-3 py-1.5 text-sm focus:border-primary outline-none member-num" value="${mem.number || ''}">
                                    <button class="fetch-btn px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50 text-xs font-medium" title="${t('sync')}">
                                        <i class="ri-refresh-line"></i> ${t('sync')}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label class="block text-xs font-medium text-gray-500 uppercase mb-1">${t('custom_name')}</label>
                                <input type="text" class="w-full bg-white dark:bg-dark-bg border border-gray-300 dark:border-gray-600 rounded px-3 py-1.5 text-sm focus:border-primary outline-none member-name" value="${mem.name || ''}">
                            </div>
                            
                            <div class="common-groups-area ${commonGroups.length === 0 ? 'hidden' : ''}">
                                <label class="block text-xs font-medium text-gray-500 uppercase mb-1">Common Groups</label>
                                <div class="flex flex-wrap gap-1">
                                    ${commonGroups.map(g => `<span class="px-2 py-0.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-[10px] rounded border border-blue-100 dark:border-blue-800/30">${g}</span>`).join('')}
                                </div>
                            </div>

                            <div class="pt-2 flex justify-end">
                                <button class="text-red-500 hover:text-red-600 text-sm flex items-center gap-1 del-btn">
                                    <i class="ri-delete-bin-line"></i> ${t('remove_member')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `);

            const numInput = item.querySelector('.member-num');
            const nameInput = item.querySelector('.member-name');
            const groupsArea = item.querySelector('.common-groups-area');
            const mainTagsArea = item.querySelector('.main-tags-area');

            numInput.oninput = (e) => mem.number = e.target.value;
            nameInput.oninput = (e) => mem.name = e.target.value;
            
            item.querySelector('.del-btn').onclick = () => {
                if(confirm(t('remove_member_confirm'))) {
                    members.splice(idx, 1);
                    renderItems(filter);
                }
            };

            item.querySelector('.fetch-btn').onclick = async function() {
                const btn = this;
                const originalHTML = btn.innerHTML;
                btn.innerHTML = '<i class="ri-loader-4-line animate-spin"></i>';
                btn.disabled = true;
                try {
                    const res = await fetch(`/api/member-info/${mem.number}`);
                    const info = await res.json();
                    if (info.name) {
                        mem.name = info.name;
                        mem.groups = info.groups || [];
                        nameInput.value = info.name;
                        item.querySelector('h4').textContent = info.name;
                        
                        // Update groups UI
                        if (mem.groups.length > 0) {
                            groupsArea.classList.remove('hidden');
                            groupsArea.querySelector('div').innerHTML = mem.groups.map(g => `<span class="px-2 py-0.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-[10px] rounded border border-blue-100 dark:border-blue-800/30">${g}</span>`).join('');
                            mainTagsArea.innerHTML = mem.groups.slice(0, 2).map(g => `<span class="px-1.5 py-0.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-[9px] rounded border border-blue-100 dark:border-blue-800/20 whitespace-nowrap">${g}</span>`).join('') + (mem.groups.length > 2 ? `<span class="text-[9px] text-gray-400">+${mem.groups.length - 2}</span>` : '');
                        }

                        // Auto-save the whole list to persist changes to DB
                        if (window.syncToText) {
                            window.syncToText();
                            const saveBtn = document.getElementById('save-btn');
                            if (saveBtn) saveBtn.click();
                        }
                    } else alert("No name found on WhatsApp.");
                } catch (e) { alert("Fetch failed"); } 
                finally {
                    btn.innerHTML = originalHTML;
                    btn.disabled = false;
                }
            };
            listContainer.appendChild(item);
        });
        if (members.length === 0) listContainer.innerHTML = `<div class="text-center text-gray-400 py-8">${t('no_members_found')}</div>`;
    }

    header.querySelector('#add-member-btn').onclick = () => {
        members.unshift({ number: '', name: '' });
        renderItems();
        setTimeout(() => listContainer.firstElementChild.querySelector('.hidden').classList.remove('hidden'), 50);
    };
    header.querySelector('#member-search').oninput = (e) => renderItems(e.target.value);
    renderItems();
}

// 2. Schedules
function renderSchedules(schedules) {
    const visualContainer = getVisualContainer();
    if(!visualContainer) return;
    visualContainer.innerHTML = '';
    const esc = (value) => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const parseCron = (str) => {
        // Handle "M H * * *" format (M=minute, H=hour)
        const match = str.trim().match(/^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/);
        if (match) return { type: 'time', value: `${String(match[2]).padStart(2, '0')}:${String(match[1]).padStart(2, '0')}` };
        return { type: 'raw', value: str };
    };
    const toCron = (timeStr) => {
        const [h, m] = timeStr.split(':').map(Number);
        return `${m} ${h} * * *`;
    };

    const addBtn = create(`<button class="w-full py-3 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-gray-500 hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2 font-medium mb-4"><i class="ri-add-line"></i> ${t('add_schedule')}</button>`);
    addBtn.onclick = () => { 
        schedules.push({ name: "New Schedule", group: "", message: "", cron: ["0 8 * * *"], enabled: true }); 
        renderSchedules(schedules); 
    };
    visualContainer.appendChild(addBtn);

    schedules.forEach((sch, idx) => {
        if (!sch.group && Array.isArray(sch.groups) && sch.groups.length > 0) {
            sch.group = sch.groups[0];
        }
        if (!sch.message) sch.message = '';
        // Default enabled if undefined
        if (sch.enabled === undefined) sch.enabled = true;

        const item = create(`
            <div class="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-xl shadow-sm transition-all hover:shadow-md mb-4 overflow-hidden">
                <!-- Header -->
                <div class="p-4 flex items-center justify-between bg-gray-50/50 dark:bg-slate-800/30 cursor-pointer select-none header-row">
                    <div class="flex items-center gap-3 overflow-hidden flex-1">
                        <div class="w-8 h-8 rounded-full ${sch.enabled ? 'bg-blue-100 text-primary dark:bg-blue-900/30' : 'bg-gray-200 text-gray-500 dark:bg-slate-700 dark:text-gray-400'} flex items-center justify-center transition-colors icon-box">
                            <i class="ri-calendar-event-line"></i>
                        </div>
                        <div class="truncate">
                            <h4 class="font-bold text-gray-900 dark:text-white text-sm truncate sch-title">${sch.name || t('schedule_name')}</h4>
                            <p class="text-xs text-gray-500 dark:text-gray-400 truncate count-text">${(sch.cron||[]).length} times • ${sch.group || t('no_group_selected')}</p>
                        </div>
                    </div>
                    
                    <div class="flex items-center gap-3">
                        <!-- Toggle -->
                        <div class="relative inline-flex items-center cursor-pointer toggle-btn" title="${sch.enabled ? 'Disable' : 'Enable'}">
                            <input type="checkbox" class="sr-only peer" ${sch.enabled ? 'checked' : ''}>
                            <div class="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                        </div>

                        <!-- Delete -->
                        <button class="text-gray-400 hover:text-red-500 transition-colors p-1 del-btn" title="Delete"><i class="ri-delete-bin-line text-lg"></i></button>
                        
                        <!-- Expand Icon -->
                        <i class="ri-arrow-down-s-line text-gray-400 transition-transform duration-200 expand-icon"></i>
                    </div>
                </div>

                <!-- Body (Collapsible) -->
                <div class="hidden border-t border-gray-200 dark:border-dark-border p-5 body-content">
                    <div class="mb-5">
                        <label class="block text-xs font-bold text-gray-500 uppercase mb-1.5 tracking-wider">${t('schedule_name')}</label>
                        <div class="relative">
                            <i class="ri-edit-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 rtl:right-3 rtl:left-auto"></i>
                            <input type="text" class="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg pl-10 rtl:pr-10 rtl:pl-4 pr-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all sch-name-inp" value="${esc(sch.name || '')}">
                        </div>
                    </div>

                    <div class="mb-5">
                        <label class="block text-xs font-bold text-gray-500 uppercase mb-1.5 tracking-wider">${t('broadcast_message')}</label>
                        <textarea class="w-full min-h-[140px] bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all sch-message-inp" placeholder="${t('broadcast_message_placeholder')}">${esc(sch.message || '')}</textarea>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <label class="block text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">${t('broadcast_times')}</label>
                            <div class="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg p-3 space-y-2 max-h-60 overflow-y-auto times-list"></div>
                            <button class="mt-2 w-full py-2 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg text-xs font-medium text-gray-500 hover:text-primary hover:border-primary transition-colors add-time-btn">
                                <i class="ri-time-line"></i> ${t('add_time')}
                            </button>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">${t('target_group_label')}</label>
                            <div class="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg p-3 min-h-[140px] flex flex-col">
                                <div class="flex-1 flex flex-col justify-start grp-container"></div>
                                <button class="mt-2 text-xs font-medium text-primary hover:bg-blue-50 dark:hover:bg-blue-900/20 py-1.5 rounded-lg transition-colors add-grp-btn text-center border border-transparent hover:border-blue-200 dark:hover:border-blue-800">
                                    <i class="ri-group-line mr-1"></i> ${t('select_group')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `);

        // Elements
        const headerRow = item.querySelector('.header-row');
        const bodyContent = item.querySelector('.body-content');
        const expandIcon = item.querySelector('.expand-icon');
        const nameInput = item.querySelector('.sch-name-inp');
        const titleText = item.querySelector('.sch-title');
        const iconBox = item.querySelector('.icon-box');
        const toggleBtn = item.querySelector('.toggle-btn');
        const deleteBtn = item.querySelector('.del-btn');
        const messageInput = item.querySelector('.sch-message-inp');

        // Toggle Expand
        const toggleExpand = () => {
            const isHidden = bodyContent.classList.contains('hidden');
            if (isHidden) {
                bodyContent.classList.remove('hidden');
                expandIcon.classList.add('rotate-180');
            } else {
                bodyContent.classList.add('hidden');
                expandIcon.classList.remove('rotate-180');
            }
        };
        headerRow.onclick = (e) => {
            if (e.target.closest('.toggle-btn') || e.target.closest('.del-btn')) return;
            toggleExpand();
        };

        // Name Sync - ensure it modifies currentData (sch is a reference)
        nameInput.oninput = (e) => {
            sch.name = e.target.value;
            titleText.textContent = sch.name || t('schedule_name');
        };
        messageInput.oninput = (e) => {
            sch.message = e.target.value;
        };

        // Enable/Disable Toggle
        toggleBtn.onclick = (e) => {
            e.stopPropagation();
            sch.enabled = !sch.enabled;
            const input = toggleBtn.querySelector('input');
            input.checked = sch.enabled;
            
            if (sch.enabled) {
                iconBox.classList.remove('bg-gray-200', 'text-gray-500', 'dark:bg-slate-700', 'dark:text-gray-400');
                iconBox.classList.add('bg-blue-100', 'text-primary', 'dark:bg-blue-900/30');
            } else {
                iconBox.classList.add('bg-gray-200', 'text-gray-500', 'dark:bg-slate-700', 'dark:text-gray-400');
                iconBox.classList.remove('bg-blue-100', 'text-primary', 'dark:bg-blue-900/30');
            }
        };

        // Delete
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            if(confirm(t('delete_confirm'))) { 
                schedules.splice(idx, 1); 
                renderSchedules(schedules); 
            }
        };

        const timesListEl = item.querySelector('.times-list');
        const updateCount = () => {
            item.querySelector('.count-text').textContent = `${(sch.cron||[]).length} times • ${sch.group || t('no_group_selected')}`;
        };

        const renderTimes = () => {
            timesListEl.innerHTML = '';
            (sch.cron||[]).forEach((cronStr, cIdx) => {
                const parsed = parseCron(cronStr);
                const row = create(`
                    <div class="flex items-center gap-2 group/time bg-white dark:bg-dark-card p-1.5 rounded-lg border border-gray-100 dark:border-gray-800 shadow-sm transition-all hover:border-primary/30">
                        ${parsed.type === 'time' ? 
                            `<div class="relative flex-1">
                                <i class="ri-time-line absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
                                <input type="time" class="w-full bg-transparent pl-7 pr-2 py-1 text-sm outline-none font-medium text-gray-700 dark:text-gray-200 time-inp" value="${esc(parsed.value)}">
                             </div>` : 
                            `<div class="relative flex-1">
                                <i class="ri-code-s-slash-line absolute left-2 top-1/2 -translate-y-1/2 text-amber-500 text-xs"></i>
                                <input type="text" class="w-full bg-transparent pl-7 pr-2 py-1 text-xs font-mono outline-none text-amber-600 dark:text-amber-500 raw-inp" value="${esc(parsed.value)}">
                             </div>`
                        }
                        <button class="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-md transition-colors del-time-btn"><i class="ri-close-line"></i></button>
                    </div>
                `);
                if (parsed.type === 'time') row.querySelector('.time-inp').onchange = (e) => { sch.cron[cIdx] = toCron(e.target.value); };
                else row.querySelector('.raw-inp').onchange = (e) => { sch.cron[cIdx] = e.target.value; };
                row.querySelector('.del-time-btn').onclick = () => { sch.cron.splice(cIdx, 1); renderTimes(); updateCount(); };
                timesListEl.appendChild(row);
            });
            if (!sch.cron || sch.cron.length === 0) timesListEl.innerHTML = `<div class="text-center text-gray-400 text-xs py-2 italic">${t('no_times_set')}</div>`;
        };
        renderTimes();
        item.querySelector('.add-time-btn').onclick = () => { sch.cron = sch.cron || []; sch.cron.push("0 12 * * *"); renderTimes(); updateCount(); };

        // Groups Logic (Existing logic reused)
        const tagContainer = item.querySelector('.grp-container');
        const renderTags = () => {
            if(!sch.group) {
                tagContainer.innerHTML = `<div class="text-center text-gray-400 text-xs py-4 italic">${t('no_groups_selected')}</div>`;
                return;
            }
            tagContainer.innerHTML = `<div class="flex flex-wrap gap-1.5">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium rounded-md border border-blue-100 dark:border-blue-800/30">
                    ${esc(sch.group)} <i class="ri-close-line cursor-pointer hover:text-red-500 transition-colors"></i>
                </span>
            </div>`;
            tagContainer.querySelector('.ri-close-line').onclick = () => {
                sch.group = "";
                updateCount();
                renderSchedules(schedules);
            };
        };
        renderTags();
        item.querySelector('.add-grp-btn').onclick = () => window.openGroupSelector(g => {
            sch.group = g;
            updateCount();
            renderSchedules(schedules);
        });

        visualContainer.appendChild(item);
    });
}

// 3. Simple List
function renderSimpleList(list, label) {
    const visualContainer = getVisualContainer();
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const wrapper = create(`
        <div>
            <div class="flex gap-2 mb-4">
                <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium shadow-sm transition-colors" id="btn-select">
                    <i class="ri-whatsapp-line mr-1"></i> ${t('from_whatsapp')}
                </button>
                <div class="flex-1 flex gap-2">
                    <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" placeholder="${t('or_type_manual')}" id="inp-manual">
                    <button class="px-4 py-2 bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-600 text-sm font-medium" id="btn-add">${t('add')}</button>
                </div>
            </div>
            <div class="flex flex-wrap gap-2" id="tags-area"></div>
        </div>
    `);
    visualContainer.appendChild(wrapper);

    const area = wrapper.querySelector('#tags-area');
    const input = wrapper.querySelector('#inp-manual');
    const render = () => {
        area.innerHTML = list.map((item, i) => `
            <div class="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-dark-card border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm text-sm text-gray-700 dark:text-gray-200">
                <span>${item}</span>
                <button class="text-gray-400 hover:text-red-500 transition-colors" data-idx="${i}"><i class="ri-close-line"></i></button>
            </div>
        `).join('');
        area.querySelectorAll('button').forEach(b => {
            b.onclick = () => { list.splice(b.dataset.idx, 1); render(); };
        });
    };
    render();

    wrapper.querySelector('#btn-select').onclick = () => window.openGroupSelector(g => { if(!list.includes(g)) { list.push(g); render(); } });
    wrapper.querySelector('#btn-add').onclick = () => { const v = input.value.trim(); if(v && !list.includes(v)) { list.push(v); input.value=''; render(); } };
}

// 4. Single Input
function renderSingleInput(list, label) {
    const visualContainer = getVisualContainer();
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const val = list[0] || '';
    const wrapper = create(`
        <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">${t('target_groups_label')}</label>
            <div class="flex gap-2">
                <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium shadow-sm transition-colors" id="btn-sel">${t('select_group')}</button>
                <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" value="${val}" id="inp-single">
            </div>
        </div>
    `);
    visualContainer.appendChild(wrapper);
    const inp = wrapper.querySelector('#inp-single');
    inp.oninput = (e) => currentData = [e.target.value];
    wrapper.querySelector('#btn-sel').onclick = () => window.openGroupSelector(g => { inp.value = g; currentData = [g]; });
}

// Keywords Renderer
function renderKeywords(keywords) {
    const visualContainer = getVisualContainer();
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const wrapper = create(`
        <div>
            <div class="flex gap-2 mb-4">
                <div class="flex-1 flex gap-2">
                    <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" placeholder="Enter keyword (e.g., trader, reseller)" id="inp-keyword">
                    <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium" id="btn-add-keyword">Add Keyword</button>
                </div>
            </div>
            <div class="flex flex-wrap gap-2" id="keywords-area"></div>
        </div>
    `);
    visualContainer.appendChild(wrapper);

    const area = wrapper.querySelector('#keywords-area');
    const input = wrapper.querySelector('#inp-keyword');
    const render = () => {
        area.innerHTML = keywords.map((item, i) => `
            <div class="inline-flex items-center gap-2 px-3 py-1.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg shadow-sm text-sm text-red-700 dark:text-red-300">
                <i class="ri-filter-line"></i>
                <span class="font-mono">${item.keyword || item}</span>
                <button class="text-red-400 hover:text-red-600 transition-colors" data-idx="${i}"><i class="ri-close-line"></i></button>
            </div>
        `).join('');
        area.querySelectorAll('button').forEach(b => {
            b.onclick = () => { keywords.splice(b.dataset.idx, 1); render(); };
        });
    };
    render();

    wrapper.querySelector('#btn-add-keyword').onclick = () => { 
        const v = input.value.trim().toLowerCase();
        if(v && !keywords.some(k => (k.keyword || k).toLowerCase() === v)) { 
            keywords.push({ keyword: v }); 
            input.value=''; 
            render(); 
        }
    };
    input.addEventListener('keypress', (e) => {
        if(e.key === 'Enter') wrapper.querySelector('#btn-add-keyword').click();
    });
}

function renderVisual(data) {
    if(!window.EDITOR_CONFIG) return;
    const { filename } = window.EDITOR_CONFIG;
    
    if (filename === 'schedules.json') renderSchedules(data);
    else if (filename === 'excluded_members.json') renderExcluded(data);
    else if (filename === 'exclusion_keywords.json') renderKeywords(data);
    else if (filename === 'groups.txt' || filename === 'source_groups.txt' || filename === 'refresh_groups.txt') renderSimpleList(data, "Group Name");
    else if (filename === 'target_group.txt') renderSingleInput(data, "Target Group");
}
