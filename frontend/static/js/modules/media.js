let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;

async function startVoiceRecord() {
    if (isRecording) return;

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Try different mime types
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
            ? 'audio/webm;codecs=opus' 
            : 'audio/webm';
            
        mediaRecorder = new MediaRecorder(stream, { mimeType });
        recordedChunks = [];
        isRecording = true;

        mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
                recordedChunks.push(e.data);
            }
        };

        mediaRecorder.onstop = async () => {
            const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
            stream.getTracks().forEach(t => t.stop());
            if (blob.size > 0) {
                await uploadVoiceMessage(blob);
            } else {
                showToast('Ошибка: запись пуста');
            }
        };

        // Collect data in 200ms chunks to ensure dataavailable is called
        mediaRecorder.start(200);
        document.getElementById('voice-indicator').style.display = 'flex';
        document.getElementById('attach-menu').style.display = 'none';
    } catch (e) {
        console.error(e);
        showToast('Нет доступа к микрофону');
    }
}

async function stopVoiceRecord() {
    if (!isRecording || !mediaRecorder) return;
    isRecording = false;
    mediaRecorder.stop();
    document.getElementById('voice-indicator').style.display = 'none';
}

function cancelVoiceRecord() {
    if (mediaRecorder && isRecording) {
        isRecording = false;
        mediaRecorder.stream?.getTracks().forEach(t => t.stop());
        mediaRecorder = null;
        recordedChunks = [];
        document.getElementById('voice-indicator').style.display = 'none';
    }
}

async function uploadVoiceMessage(blob) {
    if (!window.currentChatId) return;

    const formData = new FormData();
    formData.append('file', blob, 'voice.webm');

    showToast('Отправка голосового...');
    try {
        await api.uploadChatFile(window.currentChatId, formData);
    } catch (e) {
        showToast('Ошибка: ' + e.message);
    }
}

async function startVideoMessage() {
    document.getElementById('attach-menu').style.display = 'none';
    showToast('Видео-кружки — в разработке 🚧');
}

function startVoiceCall() {
    showToast('Голосовые звонки — в разработке 🚧');
}

function startVideoCall() {
    showToast('Видеозвонки — в разработке 🚧');
}

// Stickers
let stickerPacks = [];

async function showStickerPicker() {
    document.getElementById('attach-menu').style.display = 'none';
    const picker = document.getElementById('sticker-picker');
    picker.style.display = picker.style.display === 'none' ? 'flex' : 'none';

    if (picker.style.display === 'flex' && stickerPacks.length === 0) {
        await loadStickers();
    }
}

function hideStickerPicker() {
    document.getElementById('sticker-picker').style.display = 'none';
}

async function loadStickers() {
    try {
        stickerPacks = await api.getStickerPacks();
        renderStickers();
    } catch (e) {
        console.error(e);
    }
}

function renderStickers() {
    const content = document.getElementById('sticker-content');
    content.innerHTML = '';

    if (stickerPacks.length === 0) {
        content.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px">Стикеры не найдены</p>';
        return;
    }

    stickerPacks.forEach(pack => {
        const packName = document.createElement('div');
        packName.className = 'sticker-pack-name';
        packName.textContent = pack.name;
        content.appendChild(packName);

        const grid = document.createElement('div');
        grid.className = 'stickers-grid';

        pack.stickers.forEach(sticker => {
            const item = document.createElement('div');
            item.className = 'sticker-item';
            item.innerHTML = `<img src="${sticker.file_url}" alt="${sticker.emoji || ''}" loading="lazy">`;
            item.addEventListener('click', () => sendSticker(sticker));
            grid.appendChild(item);
        });

        content.appendChild(grid);
    });
}

async function sendSticker(sticker) {
    if (!window.currentChatId) return;
    hideStickerPicker();

    try {
        await api.sendMessage(window.currentChatId, sticker.file_url, 'sticker');
    } catch (e) {
        showToast('Ошибка отправки стикера');
    }
}

function showStickers() {
    hideMenu();
    showToast('Откройте чат и нажмите 😊 в строке ввода');
}

function showChatSearch() {
    showToast('Поиск по чату — в разработке 🚧');
}