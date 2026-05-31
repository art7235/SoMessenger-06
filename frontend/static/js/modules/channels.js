let channelsList = [];
let currentChannelId = null;

async function loadChannelsList() {
    try {
        const [pubChannels, myChannels] = await Promise.all([
            api.getChannels().catch(() => []),
            api.getMyChannels().catch(() => [])
        ]);

        // Объединяем без дублей
        const map = new Map();
        [...myChannels, ...pubChannels].forEach(c => map.set(c.id, c));
        channelsList = Array.from(map.values());
        return channelsList;
    } catch (e) {
        console.error('Ошибка загрузки каналов:', e);
        return [];
    }
}

async function openChannel(channelId) {
    currentChannelId = channelId;

    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('active-chat').style.display = 'none';
    document.getElementById('channel-view').style.display = 'flex';

    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.add('hidden');
    }

    // Активный элемент
    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.querySelector(`[data-chat-id="${channelId}"][data-is-channel="1"]`);
    if (activeItem) activeItem.classList.add('active');

    try {
        const channel = await api.getChannel(channelId);

        document.getElementById('channel-title').textContent = channel.name;
        document.getElementById('channel-subscribers').textContent =
            `${channel.subscribers_count} подписчиков`;

        const avatar = document.getElementById('channel-avatar');
        avatar.src = channel.avatar_url || '';
        avatar.onerror = () => { avatar.src = ''; };

        document.getElementById('post-btn').style.display = channel.is_owner ? 'flex' : 'none';

        await loadChannelPosts(channelId);
    } catch (e) {
        showToast('Ошибка загрузки канала');
        console.error(e);
    }
}

async function loadChannelPosts(channelId) {
    try {
        const posts = await api.getChannelPosts(channelId);
        renderPosts(posts);
    } catch (e) {
        console.error(e);
    }
}

function renderPosts(posts) {
    const container = document.getElementById('posts-list');
    container.innerHTML = '';

    if (posts.length === 0) {
        container.innerHTML = `
            <div style="text-align:center;padding:60px 20px;color:var(--text-muted)">
                <div style="font-size:48px;margin-bottom:12px">📭</div>
                <p>Постов пока нет</p>
            </div>`;
        return;
    }

    posts.forEach(post => {
        const card = document.createElement('div');
        card.className = 'post-card';

        let mediaHtml = '';
        if (post.file_url) {
            if (post.message_type === 'image') {
                mediaHtml = `<img src="${post.file_url}" class="post-media"
                    onclick="openImageViewer('${post.file_url}')" loading="lazy">`;
            } else if (post.message_type === 'video') {
                mediaHtml = `<video src="${post.file_url}" class="post-media" controls></video>`;
            }
        }

        const channelName = document.getElementById('channel-title')?.textContent || 'Канал';

        card.innerHTML = `
            <div class="post-header">
                <div>
                    <div class="post-channel-name">${escapeHtml(channelName)}</div>
                    <div class="post-time">${formatTime(post.created_at)}</div>
                </div>
            </div>
            ${mediaHtml}
            ${post.content ? `<div class="post-content">${escapeHtml(post.content)}</div>` : ''}
            <div class="post-footer">
                <button class="post-action">👁 ${post.views_count || 0}</button>
                <button class="post-action">💬 ${post.comments_count || 0}</button>
            </div>`;

        container.appendChild(card);
    });
}

function closeChannel() {
    currentChannelId = null;
    document.getElementById('channel-view').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'flex';
    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));

    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('hidden');
    }
}

// Создание канала
function showCreateChannel() {
    hideMenu();
    document.getElementById('channel-name').value = '';
    document.getElementById('channel-username').value = '';
    document.getElementById('channel-desc').value = '';
    showModal('modal-channel');
}

async function createChannel() {
    const name = document.getElementById('channel-name').value.trim();
    const username = document.getElementById('channel-username').value.trim().replace('@', '') || null;
    const description = document.getElementById('channel-desc').value.trim() || null;

    if (!name) {
        showToast('Введите название канала');
        return;
    }

    try {
        const data = await api.createChannel({
            name,
            username,
            description,
            is_public: true
        });
        closeModal();
        showToast('Канал создан! 🎉');

        // Перезагружаем список и открываем канал
        await loadChats();
        openChannel(data.id);
    } catch (e) {
        showToast('Ошибка: ' + e.message);
        console.error(e);
    }
}

// Создание поста
function showCreatePost() {
    document.getElementById('post-content').value = '';
    showModal('modal-post');
}

async function createPost() {
    const content = document.getElementById('post-content').value.trim();
    if (!content || !currentChannelId) {
        showToast('Введите текст поста');
        return;
    }

    try {
        await api.createPost(currentChannelId, content);
        closeModal();
        showToast('Пост опубликован! ✓');
        await loadChannelPosts(currentChannelId);
    } catch (e) {
        showToast('Ошибка: ' + e.message);
    }
}