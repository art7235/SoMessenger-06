const API_BASE = '/api';

const api = {
    token: localStorage.getItem('token'),

    setToken(token) {
        this.token = token;
        localStorage.setItem('token', token);
    },

    clearToken() {
        this.token = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
    },

    async request(method, path, body = null, isFormData = false) {
        const headers = {};

        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        if (!isFormData && body) {
            headers['Content-Type'] = 'application/json';
        }

        const options = {
            method,
            headers,
        };

        if (body) {
            options.body = isFormData ? body : JSON.stringify(body);
        }

        const response = await fetch(`${API_BASE}${path}`, options);

        if (response.status === 401) {
            api.clearToken();
            location.reload();
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || 'Ошибка сервера');
        }

        return data;
    },

    get(path) { return this.request('GET', path); },
    post(path, body) { return this.request('POST', path, body); },
    put(path, body) { return this.request('PUT', path, body); },
    delete(path) { return this.request('DELETE', path); },

    async upload(path, formData) {
        return this.request('POST', path, formData, true);
    },

    // Auth
    async register(data) { return this.post('/auth/register', data); },
    async verify(email, code) { return this.post('/auth/verify', { email, code }); },
    async login(email, password) { return this.post('/auth/login', { email, password }); },

    // Users
    async getMe() { return this.get('/users/me'); },
    async updateMe(data) { return this.put('/users/me', data); },
    async uploadAvatar(formData) { return this.upload('/users/me/avatar', formData); },
    async searchUsers(q) { return this.get(`/users/search?q=${encodeURIComponent(q)}`); },
    async getUser(id) { return this.get(`/users/${id}`); },

    // Chats
    async getChats() { return this.get('/chats/'); },
    async createPrivateChat(userId) { return this.post('/chats/private', { user_id: userId }); },
    async createGroupChat(name, memberIds) { return this.post('/chats/group', { name, member_ids: memberIds }); },
    async getMessages(chatId, limit = 50, offset = 0) {
        return this.get(`/chats/${chatId}/messages?limit=${limit}&offset=${offset}`);
    },
    async sendMessage(chatId, content, messageType = 'text', replyToId = null) {
        return this.post(`/chats/${chatId}/messages`, {
            content, message_type: messageType, reply_to_id: replyToId
        });
    },
    async uploadChatFile(chatId, formData) {
        return this.upload(`/chats/${chatId}/upload`, formData);
    },
    async reactToMessage(chatId, messageId, emoji) {
        return this.post(`/chats/${chatId}/messages/${messageId}/react`, { emoji });
    },
    async deleteMessage(chatId, messageId) {
        return this.delete(`/chats/${chatId}/messages/${messageId}`);
    },
    async editMessage(chatId, messageId, content) {
        return this.put(`/chats/${chatId}/messages/${messageId}`, { content });
    },

    // Channels
    async getChannels() { return this.get('/channels/'); },
    async getMyChannels() { return this.get('/channels/my'); },
    async createChannel(data) { return this.post('/channels/', data); },
    async getChannel(id) { return this.get(`/channels/${id}`); },
    async searchChannels(q) { return this.get(`/channels/search?q=${encodeURIComponent(q)}`); },
    async getChannelPosts(channelId) { return this.get(`/channels/${channelId}/posts`); },
    async subscribeToChannel(channelId) { return this.post(`/channels/${channelId}/subscribe`, {}); },
    async unsubscribeFromChannel(channelId) { return this.post(`/channels/${channelId}/unsubscribe`, {}); },
    async uploadChannelAvatar(channelId, formData) { return this.upload(`/channels/${channelId}/avatar`, formData); },
    async uploadChatAvatar(chatId, formData) { return this.upload(`/chats/${chatId}/avatar`, formData); },
    async getJoinedChannels() { return this.get('/channels/joined'); },
    async createPost(channelId, content) {
        return this.post(`/channels/${channelId}/posts`, { content });
    },

    // Stickers
    async getStickerPacks() { return this.get('/stickers/'); },
};