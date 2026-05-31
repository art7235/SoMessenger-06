let ws = null;
let wsReconnectTimer = null;
let typingTimers = {};

function connectWebSocket() {
    if (ws && ws.readyState === WebSocket.OPEN) return;
    const token = api.token;
    if (!token) return;

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${protocol}//${location.host}/ws?token=${token}`);

    ws.onopen = () => {
        console.log('✅ WebSocket подключён');
        wsReconnectTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'ping' }));
            }
        }, 30000);
    };

    ws.onmessage = (event) => {
        try {
            handleWsMessage(JSON.parse(event.data));
        } catch (e) {
            console.error('WS parse error:', e);
        }
    };

    ws.onclose = () => {
        console.log('🔌 WebSocket отключён');
        clearInterval(wsReconnectTimer);
        setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = () => ws.close();
}

function handleWsMessage(data) {
    switch (data.type) {
        case 'new_message':
            onNewMessage(data.chat_id, data.message);
            break;
        case 'typing':
            onTypingIndicator(data.user_id, data.chat_id);
            break;
        case 'reaction':
            onReactionUpdate(data);
            break;
        case 'message_deleted':
            onMessageDeleted(data.message_id, data.chat_id);
            break;
        case 'message_edited':
            onMessageEdited(data.message_id, data.content);
            break;
        case 'pong':
            break;
    }
}

function onNewMessage(chatId, message) {
    updateChatPreview(chatId, message);
    if (window.currentChatId === chatId) {
        appendMessage(message);
        scrollToBottom();
    } else {
        showToast(`💬 ${message.sender_name}: ${message.content || '📎 медиа'}`);
    }
}

function onTypingIndicator(userId, chatId) {
    if (window.currentChatId !== chatId) return;
    if (userId === window.currentUser?.id) return;
    const indicator = document.getElementById('typing-indicator');
    if (indicator) {
        indicator.textContent = 'печатает...';
        clearTimeout(typingTimers[userId]);
        typingTimers[userId] = setTimeout(() => {
            if (indicator) indicator.textContent = '';
        }, 3000);
    }
}

function onReactionUpdate(data) {
    if (window.currentChatId) {
        updateMessageReactions(data.message_id, data.emoji, data.user_id, data.added);
    }
}

function onMessageDeleted(messageId, chatId) {
    if (window.currentChatId !== chatId) return;
    const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
    if (wrapper) {
        wrapper.style.opacity = '0';
        wrapper.style.transform = 'scale(0.8)';
        wrapper.style.transition = 'all 0.2s ease';
        setTimeout(() => wrapper.remove(), 200);
    }
}

function onMessageEdited(messageId, content) {
    const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
    if (wrapper) {
        const textEl = wrapper.querySelector('.msg-text');
        if (textEl) textEl.textContent = content;
        const meta = wrapper.querySelector('.message-meta');
        if (meta && !meta.querySelector('.message-edited')) {
            const edited = document.createElement('span');
            edited.className = 'message-edited';
            edited.textContent = 'изм.';
            meta.prepend(edited);
        }
    }
}

function sendTypingIndicator(chatId, memberIds) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
            type: 'typing',
            chat_id: chatId,
            member_ids: memberIds
        }));
    }
}

function disconnectWebSocket() {
    if (ws) {
        clearInterval(wsReconnectTimer);
        ws.close();
        ws = null;
    }
}