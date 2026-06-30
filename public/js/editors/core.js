// --- EDITOR INIT ---
let currentData = null;

if (window.EDITOR_CONFIG) {
    const { filename, isJson, initialContent } = window.EDITOR_CONFIG;
    const forceVisual = window.FORCE_VISUAL === true;
    
    const textarea = $("file-content");
    const visualContainer = $("visual-editor");
    const toggleBtn = $("visual-toggle-btn");
    const saveBtn = $("save-btn");

    let isVisualMode = false;

    // Helper functions need to be global or accessible
    window.syncToVisual = function() {
        try {
            const text = textarea.value;
            currentData = isJson ? JSON.parse(text) : text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
            renderVisual(currentData);
            return true;
        } catch (e) { return false; }
    };

    window.syncToText = function() {
        if (!currentData && !forceVisual) return; 
        if (isJson) {
            textarea.value = JSON.stringify(currentData || [], null, 2);
        } else {
            const dataToSave = Array.isArray(currentData) ? currentData : [currentData];
            textarea.value = dataToSave.join('\n');
        }
    };

    window.toggleVisualMode = function() {
        isVisualMode = !isVisualMode;
        if (isVisualMode) {
            if (window.syncToVisual()) {
                textarea.classList.add('hidden');
                visualContainer.classList.remove('hidden');
                toggleBtn.innerHTML = `<i class="ri-code-line"></i><span>${t('text_mode')}</span>`;
            } else {
                alert("Invalid content.");
                isVisualMode = false;
            }
        } else {
            window.syncToText();
            textarea.classList.remove('hidden');
            visualContainer.classList.add('hidden');
            toggleBtn.innerHTML = `<i class="ri-layout-masonry-line"></i><span>${t('visual_mode')}</span>`;
        }
    };

    // Initialize
    if (forceVisual) {
        // Init Visual Mode immediately
        isVisualMode = true;
        if(textarea) textarea.classList.add('hidden');
        if(visualContainer) visualContainer.classList.remove('hidden');
        if(toggleBtn) toggleBtn.classList.add('hidden'); 
        
        try {
            // Check if initialContent is a string (legacy) or object (new Base64 logic coming)
            // But wait, the previous issue was syntax error in EJS output.
            // If we use Base64 decoding, we handle it here.
            // I'll assume I'll implement Base64 in the view, so here I need to decode.
            
            // Let's detect if it looks like Base64 or plain content
            // Actually, I'll stick to the plan: View will Base64 encode it.
            // So here I decode it.
            
            let decodedContent = initialContent;
            
            // If it matches Base64 pattern (basic check), decode. 
            // Or better, add a flag in EDITOR_CONFIG like 'isBase64'.
            if (window.EDITOR_CONFIG.isBase64) {
                decodedContent = decodeURIComponent(escape(atob(initialContent))); // Utf-8 safe decode
            }

            if (isJson) currentData = JSON.parse(decodedContent);
            else currentData = decodedContent.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        } catch (e) { 
            console.error("Init Error", e);
            currentData = []; 
        } 
        
        renderVisual(currentData);

    } else {
        // Legacy Mode
        const supportsVisual = filename.endsWith('.json') || ['groups.txt', 'source_groups.txt', 'target_group.txt', 'refresh_groups.txt'].includes(filename);
        if (supportsVisual && toggleBtn) {
            toggleBtn.classList.remove('hidden');
            toggleBtn.classList.add('inline-flex');
            toggleBtn.onclick = window.toggleVisualMode;
        }
    }

    // Save
    if(saveBtn) {
        saveBtn.onclick = async () => {
            if (isVisualMode) window.syncToText();
            const content = textarea.value;
            const originalHtml = saveBtn.innerHTML;
            
            saveBtn.disabled = true;
            saveBtn.innerHTML = `<i class="ri-loader-4-line animate-spin"></i> ${t('saving')}`;

            try {
                const res = await fetch(`/api/files/${filename}`, { 
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content })
                });
                const data = await res.json();
                
                if (data.success) {
                    saveBtn.classList.remove('bg-primary', 'hover:bg-blue-600');
                    saveBtn.classList.add('bg-green-600', 'hover:bg-green-700');
                    saveBtn.innerHTML = `<i class="ri-check-line"></i> ${t('saved')}`;
                    setTimeout(() => {
                        saveBtn.classList.add('bg-primary', 'hover:bg-blue-600');
                        saveBtn.classList.remove('bg-green-600', 'hover:bg-green-700');
                        saveBtn.innerHTML = originalHtml;
                        saveBtn.disabled = false;
                    }, 2000);
                } else throw new Error(data.error);
            } catch (e) {
                alert("Error: " + e.message);
                saveBtn.disabled = false;
                saveBtn.innerHTML = originalHtml;
            }
        };
    }
}
