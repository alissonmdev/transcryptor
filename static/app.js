document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const btnClear = document.getElementById('btn-clear');
    const sourceImage = document.getElementById('source-image');
    const viewerContainer = document.getElementById('viewer-container');
    const overlayContainer = document.getElementById('overlay-container');
    const textPlaceholder = document.getElementById('text-placeholder');
    const loadingState = document.getElementById('loading-state');
    const resultContainer = document.getElementById('result-container');
    const exportActions = document.getElementById('export-actions');
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = statusIndicator.querySelector('.status-text');
    const modeSelect = document.getElementById('mode-select');
    const regionSelect = document.getElementById('region-select');
    const regionGroup = document.getElementById('region-group');
    
    // Result details
    const badgeMode = document.getElementById('badge-mode');
    const badgeLines = document.getElementById('badge-lines');
    const badgeConfidence = document.getElementById('badge-confidence');
    const rawTextOutput = document.getElementById('raw-text-output');
    const interactiveList = document.getElementById('interactive-list');
    
    // Buttons & Tabs
    const btnCopy = document.getElementById('btn-copy');
    const btnDownload = document.getElementById('btn-download');
    const toast = document.getElementById('toast');
    const toastTitle = document.getElementById('toast-title');
    const toastBody = document.getElementById('toast-body');
    const toastClose = document.getElementById('toast-close');
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    let currentFile = null;
    let transcriptionData = null;

    // Initialize Lucide Icons
    lucide.createIcons();

    // 1. Check backend configuration status
    fetch('/api/status')
        .then(res => res.json())
        .then(data => {
            if (data.aws_configured) {
                statusIndicator.classList.add('online');
                statusText.textContent = 'AWS Conectado';
                modeSelect.value = 'aws';
            } else {
                statusIndicator.classList.add('offline');
                statusText.textContent = 'AWS Não Configurado';
                modeSelect.value = 'mock';
                showToast(
                    'AWS Não Configurado', 
                    'Nenhuma credencial AWS ativa foi encontrada no servidor. O aplicativo foi definido para o "Modo Simulador". Configure seu arquivo .env para usar chaves reais.'
                );
            }
            toggleRegionVisibility();
        })
        .catch(err => {
            console.error('Error checking API status:', err);
            statusIndicator.classList.add('offline');
            statusText.textContent = 'Erro de Conexão';
        });

    // Toggle Region Selection visibility
    modeSelect.addEventListener('change', toggleRegionVisibility);

    function toggleRegionVisibility() {
        if (modeSelect.value === 'mock') {
            regionGroup.style.display = 'none';
        } else {
            regionGroup.style.display = 'flex';
        }
    }

    // 2. Drag & Drop Handlers
    dropZone.addEventListener('click', () => fileInput.click());
    
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'));
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFile(files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    });

    function handleFile(file) {
        if (!file.type.startsWith('image/')) {
            showToast('Formato Inválido', 'Por favor, envie apenas arquivos de imagem (JPEG, PNG ou WEBP).');
            return;
        }
        currentFile = file;
        
        // Show preview
        const reader = new FileReader();
        reader.onload = (e) => {
            sourceImage.src = e.target.result;
            dropZone.style.display = 'none';
            viewerContainer.style.display = 'flex';
            btnClear.style.display = 'inline-flex';
            
            // Trigger transcription
            processTranscription();
        };
        reader.readAsDataURL(file);
    }

    // 3. Clear/Reset functionality
    btnClear.addEventListener('click', resetApp);

    function resetApp() {
        currentFile = null;
        transcriptionData = null;
        fileInput.value = '';
        sourceImage.src = '';
        overlayContainer.innerHTML = '';
        viewerContainer.style.display = 'none';
        dropZone.style.display = 'flex';
        btnClear.style.display = 'none';
        
        resultContainer.style.display = 'none';
        exportActions.style.display = 'none';
        textPlaceholder.style.display = 'flex';
        loadingState.style.display = 'none';
    }

    // 4. Send image to API for OCR
    function processTranscription() {
        textPlaceholder.style.display = 'none';
        resultContainer.style.display = 'none';
        exportActions.style.display = 'none';
        loadingState.style.display = 'flex';
        overlayContainer.innerHTML = '';

        const formData = new FormData();
        formData.append('file', currentFile);
        formData.append('mode', modeSelect.value);
        formData.append('region', regionSelect.value);

        fetch('/api/transcribe', {
            method: 'POST',
            body: formData
        })
        .then(async response => {
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.message || 'Erro desconhecido');
            }
            return result;
        })
        .then(data => {
            loadingState.style.display = 'none';
            if (data.success) {
                transcriptionData = data;
                renderResults();
            } else {
                throw new Error(data.message);
            }
        })
        .catch(err => {
            console.error('Transcription error:', err);
            loadingState.style.display = 'none';
            textPlaceholder.style.display = 'flex';
            showToast('Erro no Processamento', err.message);
        });
    }

    // 5. Render results (Raw Text, Interactive List, Bounding Boxes)
    function renderResults() {
        resultContainer.style.display = 'flex';
        exportActions.style.display = 'flex';

        const lines = transcriptionData.lines;
        
        // Metadata
        badgeMode.textContent = transcriptionData.mode === 'aws' ? 'Modo AWS' : 'Modo Simulador';
        badgeMode.className = transcriptionData.mode === 'aws' ? 'badge badge-success' : 'badge';
        badgeLines.textContent = `${lines.length} Linhas`;
        
        // Calculate average confidence
        const avgConfidence = lines.length > 0 
            ? (lines.reduce((sum, line) => sum + line.confidence, 0) / lines.length).toFixed(1) 
            : 0;
        badgeConfidence.textContent = `Confiança: ${avgConfidence}%`;

        // Tab 1: Raw text output
        const rawText = lines.map(line => line.text).join('\n');
        rawTextOutput.value = rawText;

        // Tab 2: Interactive List
        interactiveList.innerHTML = '';
        overlayContainer.innerHTML = '';

        if (lines.length === 0) {
            interactiveList.innerHTML = '<li class="tab-tip">Nenhum texto detectado.</li>';
            return;
        }

        lines.forEach(line => {
            // Render interactive list item
            const listItem = document.createElement('li');
            listItem.className = 'interactive-item';
            listItem.dataset.id = line.id;
            listItem.innerHTML = `
                <span class="item-text">${escapeHtml(line.text)}</span>
                <span class="item-conf">${line.confidence.toFixed(1)}%</span>
            `;
            interactiveList.appendChild(listItem);

            // Render bounding box
            const box = document.createElement('div');
            box.className = 'word-box';
            box.dataset.id = line.id;
            
            // AWS returns values between 0 and 1, so we convert them to percentages
            const geom = line.geometry;
            box.style.left = `${geom.left * 100}%`;
            box.style.top = `${geom.top * 100}%`;
            box.style.width = `${geom.width * 100}%`;
            box.style.height = `${geom.height * 100}%`;

            overlayContainer.appendChild(box);

            // Setup sync events
            // Hover box -> highlight list item
            box.addEventListener('mouseenter', () => highlightItem(line.id));
            box.addEventListener('mouseleave', () => clearHighlight());

            // Hover list item -> highlight box
            listItem.addEventListener('mouseenter', () => highlightItem(line.id));
            listItem.addEventListener('mouseleave', () => clearHighlight());
        });
    }

    // Highlighting Logic
    function highlightItem(id) {
        // Clear previous active states
        clearHighlight();

        const box = overlayContainer.querySelector(`.word-box[data-id="${id}"]`);
        const item = interactiveList.querySelector(`.interactive-item[data-id="${id}"]`);

        if (box) box.classList.add('active');
        if (item) {
            item.classList.add('active');
            item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    function clearHighlight() {
        overlayContainer.querySelectorAll('.word-box').forEach(b => b.classList.remove('active'));
        interactiveList.querySelectorAll('.interactive-item').forEach(i => i.classList.remove('active'));
    }

    // 6. Tabs switching
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            tabButtons.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            const tabId = btn.dataset.tab;
            document.getElementById(tabId).classList.add('active');
        });
    });

    // 7. Clipboard and File Downloading
    btnCopy.addEventListener('click', () => {
        rawTextOutput.select();
        document.execCommand('copy');
        
        // Temporarily change button visual to show success
        const originalContent = btnCopy.innerHTML;
        btnCopy.innerHTML = '<i data-lucide="check"></i> Copiado!';
        btnCopy.classList.add('btn-primary');
        lucide.createIcons();
        
        setTimeout(() => {
            btnCopy.innerHTML = originalContent;
            btnCopy.classList.remove('btn-primary');
            lucide.createIcons();
        }, 2000);
    });

    btnDownload.addEventListener('click', () => {
        if (!transcriptionData) return;
        const text = rawTextOutput.value;
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        
        // Clean original filename to save text file
        const originalName = transcriptionData.filename || 'transcricao.jpg';
        const txtName = originalName.substring(0, originalName.lastIndexOf('.')) + '_transcrito.txt';
        
        a.href = url;
        a.download = txtName;
        a.click();
        URL.revokeObjectURL(url);
    });

    // 8. Toast Helper
    function showToast(title, body) {
        toastTitle.textContent = title;
        toastBody.textContent = body;
        toast.style.display = 'block';

        // Auto close after 8 seconds
        setTimeout(() => {
            toast.style.display = 'none';
        }, 8000);
    }

    toastClose.addEventListener('click', () => {
        toast.style.display = 'none';
    });

    function escapeHtml(text) {
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
});
