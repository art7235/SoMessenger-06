function showProfile() {
    hideMenu();
    const user = window.currentUser;
    if (!user) return;

    document.getElementById('profile-name').value = user.display_name || '';
    document.getElementById('profile-bio').value = user.bio || '';
    document.getElementById('profile-username').textContent = '@' + (user.username || '');

    const avatar = document.getElementById('profile-avatar');
    if (user.avatar_url) {
        avatar.src = user.avatar_url;
    } else {
        avatar.src = '';
        avatar.style.background = 'var(--bg-tertiary)';
    }

    document.getElementById('profile-panel').style.display = 'flex';
}

function hideProfile() {
    document.getElementById('profile-panel').style.display = 'none';
}

async function saveProfile() {
    const displayName = document.getElementById('profile-name').value.trim();
    const bio = document.getElementById('profile-bio').value.trim();

    if (!displayName) { showToast('Введите имя'); return; }

    try {
        await api.updateMe({ display_name: displayName, bio });
        window.currentUser.display_name = displayName;
        window.currentUser.bio = bio;
        localStorage.setItem('user', JSON.stringify(window.currentUser));
        showToast('Профиль сохранён ✓');
    } catch (e) {
        showToast('Ошибка: ' + e.message);
    }
}

async function uploadAvatar(input) {
    const file = input.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    showToast('Загрузка аватара...');
    try {
        const data = await api.uploadAvatar(formData);
        window.currentUser.avatar_url = data.avatar_url;
        localStorage.setItem('user', JSON.stringify(window.currentUser));
        document.getElementById('profile-avatar').src = data.avatar_url;
        showToast('Аватар обновлён ✓');
    } catch (e) {
        showToast('Ошибка загрузки: ' + e.message);
    }
    input.value = '';
}