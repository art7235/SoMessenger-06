let replyToMessage = null;
let editingMessage = null;
let currentMessages = [];

// Touch
let touchStartX = 0;
let touchStartY = 0;
let isSwiping = false;

async function loadMessages(chatId) {
    try {
        const messages = await api.getMessages(chatId, 50, 0);
        currentMessages = messages;
        renderMessages(messages);
        scrollToBottom();
    } catch (e) {
        console.error('Ошибка загрузки сообщений:', e);
    }
}

function renderMessages(messages) {
    const list = document.getElementById('messages-list');
    list.innerHTML = '';
    let lastDate = null;

    messages.forEach(msg => {
        const msgDate = new Date(msg.created_at).toLocaleDateString('ru-RU');
        if (msgDate !== lastDate) {
            const divider = document.createElement('div');
            divider.className = 'date-divider';
            divider.textContent = msgDate;
            list.appendChild(divider);
            lastDate = msgDate;
        }
        list.appendChild(createMessageEl(msg));
    });

    // Typing indicator
    const indicator = document.createElement('div');
    indicator.id = 'typing-indicator';
    indicator.className = 'typing-indicator';
    list.appendChild(indicator);
}

function createMessageEl(msg) {
    const isOwn = msg.sender_id === window.currentUser?.id;
    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${isOwn ? 'outgoing' : 'incoming'}`;
    wrapper.dataset.messageId = msg.id;
    wrapper.innerHTML = buildMessageHtml(msg, isOwn);
    attachMessageEvents(wrapper, msg, isOwn);
    return wrapper;
}

function attachMessageEvents(wrapper, msg, isOwn) {
    // Панель действий рендерится через CSS :hover
    // Но кнопки добавляем динамически
    buildActionPanel(wrapper, msg, isOwn);

    // Свайп вправо для ответа (телефон)
    wrapper.addEventListener('touchstart', (e) => {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        isSwiping = false;
    }, { passive: true });

    wrapper.addEventListener('touchmove', (e) => {
        const dx = e.touches[0].clientX - touchStartX;
        const dy = Math.abs(e.touches[0].clientY - touchStartY);

        if (dy > 15 && !isSwiping) return;

        if (dx > 10) {
            isSwiping = true;
        }

        if (isSwiping && dx > 0 && dx < 80) {
            wrapper.style.transform = `translateX(${dx * 0.6}px)`;
            wrapper.style.transition = 'none';

            const arrow = wrapper.querySelector('.swipe-reply-arrow');
            if (arrow) {
                arrow.style.opacity = Math.min(dx / 60, 1).toString();
            }
        }
    }, { passive: true });

    wrapper.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - touchStartX;
        wrapper.style.transition = 'transform 0.2s ease';
        wrapper.style.transform = 'translateX(0)';

        const arrow = wrapper.querySelector('.swipe-reply-arrow');
        if (arrow) arrow.style.opacity = '0';

        if (isSwiping && dx > 50) {
            setReply(msg);
            vibrateDevice();
        }
        isSwiping = false;
    });
}

function buildActionPanel(wrapper, msg, isOwn) {
    const panel = document.createElement('div');
    panel.className = 'message-actions-panel';

    // Кнопка ответить
    const replyBtn = document.createElement('button');
    replyBtn.className = 'msg-action-btn';
    replyBtn.title = 'Ответить';
    replyBtn.innerHTML = '↩';
    replyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllPopups();
        setReply(msg);
    });
    panel.appendChild(replyBtn);

    // Кнопка реакция
    const reactBtn = document.createElement('button');
    reactBtn.className = 'msg-action-btn';
    reactBtn.title = 'Реакция';
    reactBtn.innerHTML = '😊';
    reactBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showReactionPicker(e, msg.id, wrapper);
    });
    panel.appendChild(reactBtn);

    // Редактировать (только свои текстовые)
    if (isOwn && msg.message_type === 'text') {
        const editBtn = document.createElement('button');
        editBtn.className = 'msg-action-btn';
        editBtn.title = 'Редактировать';
        editBtn.innerHTML = '✏️';
        editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllPopups();
            startEdit(msg);
        });
        panel.appendChild(editBtn);
    }

    // Удалить (только свои)
    if (isOwn) {
        const delBtn = document.createElement('button');
        delBtn.className = 'msg-action-btn danger';
        delBtn.title = 'Удалить';
        delBtn.innerHTML = '🗑';
        delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            showDeleteMenu(e, msg.id, wrapper);
        });
        panel.appendChild(delBtn);
    }

    // Стрелка для свайпа
    const arrow = document.createElement('div');
    arrow.className = 'swipe-reply-arrow';
    arrow.innerHTML = '↩';
    wrapper.appendChild(arrow);

    wrapper.appendChild(panel);

    // Нажатие на пузырь на телефоне = реакции
    const bubble = wrapper.querySelector('.message-bubble');
    if (bubble) {
        let longPressTimer = null;
        let moved = false;

        bubble.addEventListener('touchstart', (e) => {
            moved = false;
            longPressTimer = setTimeout(() => {
                if (!moved) {
                    showReactionPicker(e, msg.id, wrapper);
                }
            }, 400);
        }, { passive: true });

        bubble.addEventListener('touchmove', () => {
            moved = true;
            if (longPressTimer) {
                clearTimeout(longPressTimer);
                longPressTimer = null;
            }
        }, { passive: true });

        bubble.addEventListener('touchend', () => {
            if (longPressTimer) {
                clearTimeout(longPressTimer);
                longPressTimer = null;
            }
        });
    }
}

// Reaction Picker
const EMOJIS = ['❤️', '👍', '😂', '😮', '😢', '🔥', '👏', '😡'];

function showReactionPicker(e, messageId, wrapperEl) {
    closeAllPopups();

    const picker = document.createElement('div');
    picker.className = 'reaction-picker';
    picker.id = 'reaction-picker';

    EMOJIS.forEach(emoji => {
        const btn = document.createElement('button');
        btn.className = 'reaction-picker-btn';
        btn.textContent = emoji;
        btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            reactToMessage(messageId, emoji);
            picker.remove();
        });
        picker.appendChild(btn);
    });

    // Позиционируем над сообщением
    document.body.appendChild(picker);

    const rect = wrapperEl.getBoundingClientRect();
    const pickerW = picker.offsetWidth || 280;
    const pickerH = picker.offsetHeight || 50;

    let top = rect.top - pickerH - 8;
    let left = rect.left + (rect.width / 2) - (pickerW / 2);

    // Не выходим за края
    if (top < 8) top = rect.bottom + 8;
    if (left < 8) left = 8;
    if (left + pickerW > window.innerWidth - 8) left = window.innerWidth - pickerW - 8;

    picker.style.top = top + 'px';
    picker.style.left = left + 'px';

    // Закрыть при клике вне
    setTimeout(() => {
        document.addEventListener('click', closePicker, { once: true });
        document.addEventListener('touchstart', closePicker, { once: true });
    }, 50);

    function closePicker() {
        picker.remove();
    }
}

async function reactToMessage(messageId, emoji) {
    if (!window.currentChatId) return;
    try {
        await api.reactToMessage(window.currentChatId, messageId, emoji);
    } catch (e) {
        console.error('Ошибка реакции:', e);
    }
}

function updateMessageReactions(messageId, emoji, userId, added) {
    const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
    if (!wrapper) return;

    const msg = currentMessages.find(m => m.id === messageId);
    if (!msg) return;

    if (!msg.reactions) msg.reactions = {};
    if (added) {
        msg.reactions[emoji] = (msg.reactions[emoji] || 0) + 1;
    } else {
        msg.reactions[emoji] = Math.max(0, (msg.reactions[emoji] || 1) - 1);
        if (msg.reactions[emoji] === 0) delete msg.reactions[emoji];
    }

    // Ре-рендер реакций
    let reactionsEl = wrapper.querySelector('.message-reactions');
    const meta = wrapper.querySelector('.message-meta');

    if (!reactionsEl) {
        reactionsEl = document.createElement('div');
        reactionsEl.className = 'message-reactions';
        if (meta) wrapper.insertBefore(reactionsEl, meta);
        else wrapper.appendChild(reactionsEl);
    }

    reactionsEl.innerHTML = '';
    Object.entries(msg.reactions).forEach(([em, count]) => {
        if (count <= 0) return;
        const badge = document.createElement('button');
        badge.className = 'reaction-badge';
        badge.innerHTML = `${em} <span>${count}</span>`;
        badge.addEventListener('click', () => reactToMessage(messageId, em));
        reactionsEl.appendChild(badge);
    });
}

// Delete Menu
function showDeleteMenu(e, messageId, wrapperEl) {
    closeAllPopups();

    const menu = document.createElement('div');
    menu.className = 'delete-menu';
    menu.id = 'delete-menu';

    const forAll = document.createElement('button');
    forAll.className = 'delete-menu-btn danger';
    forAll.textContent = '🗑 Удалить у всех';
    forAll.addEventListener('click', (ev) => {
        ev.stopPropagation();
        deleteMsg(messageId);
        menu.remove();
    });

    const forMe = document.createElement('button');
    forMe.className = 'delete-menu-btn';
    forMe.textContent = '🗑 Удалить у себя';
    forMe.addEventListener('click', (ev) => {
        ev.stopPropagation();
        // Локально убираем без запроса
        const el = document.querySelector(`[data-message-id="${messageId}"]`);
        if (el) {
            el.style.transition = 'all 0.2s';
            el.style.opacity = '0';
            el.style.transform = 'scale(0.8)';
            setTimeout(() => el.remove(), 200);
        }
        menu.remove();
    });

    const cancel = document.createElement('button');
    cancel.className = 'delete-menu-btn';
    cancel.textContent = '✕ Отмена';
    cancel.addEventListener('click', (ev) => {
        ev.stopPropagation();
        menu.remove();
    });

    menu.appendChild(forAll);
    menu.appendChild(forMe);
    menu.appendChild(cancel);
    document.body.appendChild(menu);

    // Позиционируем рядом с сообщением
    const rect = wrapperEl.getBoundingClientRect();
    const menuW = 200;
    const menuH = 130;

    let top = rect.bottom + 4;
    let left = rect.left;

    if (top + menuH > window.innerHeight - 8) top = rect.top - menuH - 4;
    if (left + menuW > window.innerWidth - 8) left = window.innerWidth - menuW - 8;
    if (left < 8) left = 8;

    menu.style.top = top + 'px';
    menu.style.left = left + 'px';

    setTimeout(() => {
        document.addEventListener('click', () => menu.remove(), { once: true });
        document.addEventListener('touchstart', () => menu.remove(), { once: true });
    }, 50);
}

async function deleteMsg(messageId) {
    if (!window.currentChatId) return;
    try {
        await api.deleteMessage(window.currentChatId, messageId);
    } catch (e) {
        showToast('Ошибка удаления');
    }
}

// Edit
function startEdit(msg) {
    editingMessage = msg;
    cancelReply();

    const input = document.getElementById('message-input');
    input.value = msg.content || '';
    input.focus();
    adjustTextarea(input);
    updateSendButton();

    // Показываем edit bar вместо reply preview
    showEditBar(msg);
}

function showEditBar(msg) {
    // Убираем старый edit bar если есть
    cancelEdit(false);

    const bar = document.createElement('div');
    bar.className = 'edit-bar';
    bar.id = 'edit-bar';
    bar.innerHTML = `
        <div class="edit-bar-line"></div>
        <div class="edit-bar-content">
            <div class="edit-bar-label">✏️ Редактирование</div>
            <div class="edit-bar-text">${escapeHtml(msg.content || '')}</div>
        </div>
        <button class="edit-bar-cancel" onclick="cancelEdit(true)">✕</button>`;

    const inputArea = document.querySelector('.message-input-area');
    inputArea.parentNode.insertBefore(bar, inputArea);
}

function cancelEdit(clearInput = true) {
    editingMessage = null;
    const bar = document.getElementById('edit-bar');
    if (bar) bar.remove();
    if (clearInput) {
        document.getElementById('message-input').value = '';
        adjustTextarea(document.getElementById('message-input'));
        updateSendButton();
    }
}

// Build HTML
function buildMessageHtml(msg, isOwn) {
    if (msg.message_type === 'sticker') {
        return buildStickerHtml(msg);
    }

    let contentHtml = '';

    // Reply bubble
    if (msg.reply_to) {
        const replyName = msg.reply_to.sender_id === window.currentUser?.id
            ? 'Вы'
            : escapeHtml(msg.reply_to.sender_name || 'Пользователь');
        const replyText = escapeHtml(
            msg.reply_to.content || getMessageTypeLabel(msg.reply_to.message_type) || 'Медиа'
        );
        contentHtml += `
            <div class="message-reply-bubble" onclick="scrollToMessage(${msg.reply_to.id})">
                <div class="reply-bubble-line"></div>
                <div class="reply-bubble-content">
                    <span class="reply-bubble-name">${replyName}</span>
                    <span class="reply-bubble-text">${replyText}</span>
                </div>
            </div>`;
    }

    // Content
    switch (msg.message_type) {
        case 'text':
            contentHtml += `<div class="msg-text">${formatMessageText(msg.content || '')}</div>`;
            break;
        case 'image':
            contentHtml += `<img src="${msg.file_url}" class="message-image"
                onclick="openImageViewer('${msg.file_url}')" loading="lazy" alt="фото">`;
            if (msg.content) {
                contentHtml += `<div class="msg-text media-caption">${escapeHtml(msg.content)}</div>`;
            }
            break;
        case 'video':
            contentHtml += `<video src="${msg.file_url}" class="message-video" controls preload="metadata"></video>`;
            break;
        case 'voice':
        case 'audio':
            contentHtml += buildVoiceHtml(msg);
            break;
        case 'file':
            contentHtml += buildFileHtml(msg);
            break;
        default:
            contentHtml += `<div class="msg-text">${escapeHtml(msg.content || '')}</div>`;
    }

    // Reactions
    let reactionsHtml = '';
    if (msg.reactions && Object.keys(msg.reactions).length > 0) {
        reactionsHtml = '<div class="message-reactions">';
        Object.entries(msg.reactions).forEach(([emoji, count]) => {
            if (count > 0) {
                reactionsHtml += `<button class="reaction-badge"
                    onclick="reactToMessage(${msg.id}, '${emoji}')">
                    ${emoji} <span>${count}</span>
                </button>`;
            }
        });
        reactionsHtml += '</div>';
    }

    const editedHtml = msg.is_edited ? '<span class="message-edited">изм.</span>' : '';
    const statusHtml = isOwn ? '<span class="message-status read">✓✓</span>' : '';
    const senderHtml = !isOwn
        ? `<div class="message-sender-name">${escapeHtml(msg.sender_name || '')}</div>`
        : '';

    return `
        ${senderHtml}
        <div class="message-bubble">
            ${contentHtml}
        </div>
        ${reactionsHtml}
        <div class="message-meta">
            ${editedHtml}
            <span class="message-time">${formatTime(msg.created_at)}</span>
            ${statusHtml}
        </div>`;
}

// Voice — Telegram style
function buildVoiceHtml(msg) {
    const id = `voice-${msg.id}`;
    const bars = generateWaveBars();
    return `
        <div class="voice-message" id="${id}">
            <button class="voice-play-btn" onclick="toggleVoice('${id}', '${msg.file_url}')">
                <svg class="play-icon" viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                    <path d="M8 5v14l11-7z"/>
                </svg>
                <svg class="pause-icon" viewBox="0 0 24 24" fill="currentColor" width="18" height="18" style="display:none">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                </svg>
            </button>
            <div class="voice-content">
                <div class="voice-waveform" onclick="seekVoice('${id}', event, '${msg.file_url}')">
                    ${bars}
                </div>
                <div class="voice-duration" id="${id}-dur">0:00</div>
            </div>
        </div>`;
}

function generateWaveBars() {
    const pattern = [3,4,7,10,14,18,22,20,16,12,9,13,18,21,19,15,11,8,12,17,20,18,14,10,7,5,8,12,16,14];
    return pattern.map((h, i) =>
        `<div class="wave-bar" style="height:${h}px" data-idx="${i}"></div>`
    ).join('');
}

// Audio players
const audioPlayers = {};

function toggleVoice(id, url) {
    if (!audioPlayers[id]) {
        audioPlayers[id] = new Audio(url);
        audioPlayers[id].addEventListener('timeupdate', () => updateVoiceUI(id));
        audioPlayers[id].addEventListener('ended', () => resetVoiceUI(id));
        audioPlayers[id].addEventListener('loadedmetadata', () => {
            const el = document.getElementById(`${id}-dur`);
            if (el) el.textContent = fmtTime(audioPlayers[id].duration);
        });
    }

    const audio = audioPlayers[id];

    // Останавливаем остальные
    Object.entries(audioPlayers).forEach(([oid, oa]) => {
        if (oid !== id && !oa.paused) {
            oa.pause();
            resetVoiceUI(oid);
        }
    });

    const container = document.getElementById(id);
    if (!container) return;

    if (audio.paused) {
        audio.play();
        setVoicePlaying(container, true);
    } else {
        audio.pause();
        setVoicePlaying(container, false);
    }
}

function seekVoice(id, e, url) {
    if (!audioPlayers[id]) {
        toggleVoice(id, url);
        return;
    }
    const audio = audioPlayers[id];
    const container = document.getElementById(id);
    if (!container || !audio.duration) return;

    const waveform = container.querySelector('.voice-waveform');
    const rect = waveform.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
}

function setVoicePlaying(container, playing) {
    const play = container.querySelector('.play-icon');
    const pause = container.querySelector('.pause-icon');
    if (play) play.style.display = playing ? 'none' : 'block';
    if (pause) pause.style.display = playing ? 'block' : 'none';
}

function updateVoiceUI(id) {
    const audio = audioPlayers[id];
    const container = document.getElementById(id);
    if (!audio || !container) return;

    const progress = audio.duration ? audio.currentTime / audio.duration : 0;
    const bars = container.querySelectorAll('.wave-bar');
    const activeCount = Math.floor(progress * bars.length);
    bars.forEach((bar, i) => bar.classList.toggle('active', i < activeCount));

    const dur = document.getElementById(`${id}-dur`);
    if (dur) dur.textContent = fmtTime(audio.currentTime);
}

function resetVoiceUI(id) {
    const container = document.getElementById(id);
    if (!container) return;
    setVoicePlaying(container, false);
    container.querySelectorAll('.wave-bar').forEach(b => b.classList.remove('active'));
    const dur = document.getElementById(`${id}-dur`);
    const audio = audioPlayers[id];
    if (dur && audio) dur.textContent = fmtTime(audio.duration || 0);
}

function fmtTime(s) {
    if (!s || isNaN(s)) return '0:00';
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

// File
function buildFileHtml(msg) {
    const name = msg.file_name || 'файл';
    const ext = name.split('.').pop().toUpperCase().slice(0, 4);
    return `
        <div class="message-file"
            onclick="downloadFile('${msg.file_url}', '${escapeHtml(name)}')">
            <div class="file-icon-wrap">
                <span class="file-ext">${escapeHtml(ext)}</span>
            </div>
            <div class="file-info">
                <div class="file-name">${escapeHtml(name)}</div>
                <div class="file-size">${msg.file_size ? formatFileSize(msg.file_size) : ''}</div>
            </div>
            <div class="file-download-icon">⬇</div>
        </div>`;
}

// Sticker
function buildStickerHtml(msg) {
    return `
        <img src="${msg.file_url}" class="sticker-message" alt="стикер">
        <div class="message-meta">
            <span class="message-time">${formatTime(msg.created_at)}</span>
        </div>`;
}

// Reply
function setReply(msg) {
    cancelEdit();
    replyToMessage = msg;
    document.getElementById('reply-preview').style.display = 'flex';
    document.getElementById('reply-name').textContent =
        msg.sender_id === window.currentUser?.id ? 'Вы' : (msg.sender_name || 'Пользователь');
    document.getElementById('reply-text').textContent =
        msg.content || getMessageTypeLabel(msg.message_type);
    document.getElementById('message-input').focus();
}

function cancelReply() {
    replyToMessage = null;
    document.getElementById('reply-preview').style.display = 'none';
}

// Send / Edit
async function sendMessage() {
    const input = document.getElementById('message-input');
    const content = input.value.trim();
    if (!content || !window.currentChatId) return;

    // Если редактируем
    if (editingMessage) {
        try {
            await api.editMessage(window.currentChatId, editingMessage.id, content);
            // Обновляем локально сразу
            const wrapper = document.querySelector(`[data-message-id="${editingMessage.id}"]`);
            if (wrapper) {
                const textEl = wrapper.querySelector('.msg-text');
                if (textEl) textEl.innerHTML = formatMessageText(content);
                const meta = wrapper.querySelector('.message-meta');
                if (meta && !meta.querySelector('.message-edited')) {
                    const edited = document.createElement('span');
                    edited.className = 'message-edited';
                    edited.textContent = 'изм.';
                    meta.prepend(edited);
                }
            }
            // Обновляем в массиве
            const msgObj = currentMessages.find(m => m.id === editingMessage.id);
            if (msgObj) {
                msgObj.content = content;
                msgObj.is_edited = true;
            }
        } catch (e) {
            showToast('Ошибка редактирования: ' + e.message);
        }
        cancelEdit(true);
        return;
    }

    // Обычная отправка
    input.value = '';
    adjustTextarea(input);
    updateSendButton();

    try {
        await api.sendMessage(
            window.currentChatId, content, 'text',
            replyToMessage?.id || null
        );
        cancelReply();
    } catch (e) {
        showToast('Ошибка отправки: ' + e.message);
    }
}

function handleInputKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
    if (e.key === 'Escape') {
        if (editingMessage) cancelEdit(true);
        else cancelReply();
    }
}

let typingTimeout = null;

function handleInputChange() {
    adjustTextarea(document.getElementById('message-input'));
    updateSendButton();
    clearTimeout(typingTimeout);
    if (window.currentChatId && window.currentChatMembers?.length > 0) {
        sendTypingIndicator(window.currentChatId, window.currentChatMembers);
    }
}

function updateSendButton() {
    const input = document.getElementById('message-input');
    const hasText = input.value.trim().length > 0;
    document.getElementById('send-btn').style.display = hasText ? 'flex' : 'none';
    document.getElementById('voice-btn').style.display = hasText ? 'none' : 'flex';
}

function adjustTextarea(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

// Append new message
function appendMessage(msg) {
    const list = document.getElementById('messages-list');
    const isOwn = msg.sender_id === window.currentUser?.id;
    const indicator = document.getElementById('typing-indicator');

    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${isOwn ? 'outgoing' : 'incoming'}`;
    wrapper.dataset.messageId = msg.id;
    wrapper.innerHTML = buildMessageHtml(msg, isOwn);
    attachMessageEvents(wrapper, msg, isOwn);
    buildActionPanel(wrapper, msg, isOwn);

    if (indicator) list.insertBefore(wrapper, indicator);
    else list.appendChild(wrapper);

    currentMessages.push(msg);
}

function scrollToBottom() {
    const c = document.getElementById('messages-container');
    setTimeout(() => { c.scrollTop = c.scrollHeight; }, 50);
}

function scrollToMessage(messageId) {
    const el = document.querySelector(`[data-message-id="${messageId}"]`);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('highlight');
        setTimeout(() => el.classList.remove('highlight'), 1500);
    }
}

// Popups
function closeAllPopups() {
    document.getElementById('reaction-picker')?.remove();
    document.getElementById('delete-menu')?.remove();
}

// Helpers
function formatMessageText(text) {
    const escaped = escapeHtml(text);
    return escaped.replace(
        /(https?:\/\/[^\s<]+)/g,
        url => `<a href="${url}" target="_blank" rel="noopener" class="msg-link">${url}</a>`
    );
}

function openImageViewer(url) {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position:fixed;inset:0;background:rgba(0,0,0,0.95);
        z-index:9999;display:flex;align-items:center;
        justify-content:center;cursor:zoom-out;`;
    overlay.innerHTML = `<img src="${url}" style="max-width:95vw;max-height:95vh;
        border-radius:8px;object-fit:contain">`;
    overlay.addEventListener('click', () => overlay.remove());
    document.body.appendChild(overlay);
}

function downloadFile(url, name) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
}

function vibrateDevice() {
    if (navigator.vibrate) navigator.vibrate(30);
}

// Attach
function showAttachMenu() {
    const menu = document.getElementById('attach-menu');
    menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
}

async function uploadFile(input) {
    const file = input.files[0];
    if (!file || !window.currentChatId) return;
    document.getElementById('attach-menu').style.display = 'none';

    const formData = new FormData();
    formData.append('file', file);
    if (replyToMessage) formData.append('reply_to_id', replyToMessage.id);

    showToast('Загрузка...');
    try {
        await api.uploadChatFile(window.currentChatId, formData);
        cancelReply();
    } catch (e) {
        showToast('Ошибка: ' + e.message);
    }
    input.value = '';
}