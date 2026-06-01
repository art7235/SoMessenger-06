let replyToMessage = null;
let editingMessage = null;
window.currentMessages = [];
let activePostId = null;

async function loadMessages(chatId) {
    try {
        const msgs = await api.getMessages(chatId);
        window.currentMessages = msgs;
        renderMessages(msgs);
        scrollToBottom();
    } catch (e) {}
}

function renderMessages(msgs) {
    const list = document.getElementById('messages-list');
    list.innerHTML = '';
    msgs.forEach(msg => {
        const el = document.createElement('div');
        el.className = `message-wrapper ${msg.sender_id === currentUser.id ? 'outgoing' : 'incoming'}`;
        el.innerHTML = buildMessageHtml(msg, msg.sender_id === currentUser.id);
        list.appendChild(el);
    });
}

function buildMessageHtml(msg, isOwn) {
    if (msg.message_type === 'sticker') {
        return `<img src="${msg.file_url}" class="sticker-message">`;
    }
    let content = '';
    if (msg.reply_to) {
        content += `<div class="message-reply-bubble"><b>${msg.reply_to.sender_name}</b>: ${msg.reply_to.content || 'Медиа'}</div>`;
    }
    if (msg.message_type === 'image') content += `<img src="${msg.file_url}" class="message-image">`;
    if (msg.content) content += `<div class="msg-text">${formatMessageText(msg.content)}</div>`;
    
    let reactions = '';
    if (msg.reactions && Object.keys(msg.reactions).length > 0) {
        reactions = '<div class="message-reactions">' + Object.entries(msg.reactions).map(([em, count]) => `<span class="reaction-badge">${em} ${count}</span>`).join('') + '</div>';
    }

    let footer = '';
    if (msg._isPost) {
        footer = `<div class="post-meta-footer"><span>👁 ${msg.views_count}</span><button onclick="showComments(${msg.id})">Комментарии</button></div>`;
    }

    return `<div class="message-bubble ${msg._isPost ? 'post-bubble' : ''}">${content}${footer}</div>${reactions}<div class="message-meta">${formatTime(msg.created_at)}</div>`;
}

async function showComments(postId) {
    activePostId = postId;
    showModal('modal-comments');
    const container = document.getElementById('comments-container');
    container.innerHTML = 'Загрузка...';
    try {
        const comments = await api.get(`/channels/${currentChannelId}/posts/${postId}/comments`);
        container.innerHTML = comments.map(c => `<div style="margin-bottom:8px"><b>${c.author_id}</b>: ${escapeHtml(c.content)}</div>`).join('');
    } catch (e) {}
}

async function submitComment() {
    const content = document.getElementById('comment-input').value;
    if (!content) return;
    await api.post(`/channels/${currentChannelId}/posts/${activePostId}/comments`, { content });
    document.getElementById('comment-input').value = '';
    showComments(activePostId);
}

async function sendMessage() {
    const input = document.getElementById('message-input');
    const content = input.value.trim();
    if (!content) return;

    if (typeof currentChannelId !== 'undefined' && currentChannelId) {
        await api.createPost(currentChannelId, content);
        input.value = '';
        loadChannelPosts(currentChannelId);
        return;
    }

    if (!window.currentChatId) return;
    await api.sendMessage(window.currentChatId, content, 'text', replyToMessage?.id);
    input.value = '';
    cancelReply();
    loadMessages(window.currentChatId);
}

async function uploadFile(input) {
    const file = input.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    if (typeof currentChannelId !== 'undefined' && currentChannelId) {
        const res = await api.createPost(currentChannelId, "");
        await api.upload(`/channels/${currentChannelId}/posts/${res.id}/upload`, formData);
        loadChannelPosts(currentChannelId);
    } else {
        await api.uploadChatFile(window.currentChatId, formData);
        loadMessages(window.currentChatId);
    }
}

function handleInputKeydown(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }
function formatMessageText(t) { return escapeHtml(t).replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank">$1</a>'); }
function cancelReply() { replyToMessage = null; document.getElementById('reply-preview').style.display = 'none'; }
