let pendingEmail = '';

function showRegister() {
    document.getElementById('login-form').classList.remove('active');
    document.getElementById('verify-form').classList.remove('active');
    document.getElementById('register-form').classList.add('active');
    clearAuthError();
}

function showLogin() {
    document.getElementById('register-form').classList.remove('active');
    document.getElementById('verify-form').classList.remove('active');
    document.getElementById('login-form').classList.add('active');
    clearAuthError();
}

function showVerify() {
    document.getElementById('register-form').classList.remove('active');
    document.getElementById('login-form').classList.remove('active');
    document.getElementById('verify-form').classList.add('active');
    clearAuthError();
    setTimeout(() => document.getElementById('c1').focus(), 100);
}

function showAuthError(msg) {
    document.getElementById('auth-error').textContent = msg;
}

function clearAuthError() {
    document.getElementById('auth-error').textContent = '';
}

function setAuthLoading(show) {
    document.getElementById('auth-loading').style.display = show ? 'block' : 'none';
}

// Code inputs
document.addEventListener('DOMContentLoaded', () => {
    const inputs = document.querySelectorAll('.code-input');

    inputs.forEach((input, index) => {
        input.addEventListener('input', (e) => {
            const val = e.target.value.replace(/\D/g, '');
            e.target.value = val;
            if (val && index < inputs.length - 1) {
                inputs[index + 1].focus();
            }
            if (val && index === inputs.length - 1) {
                document.getElementById('verify-btn').click();
            }
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && !input.value && index > 0) {
                inputs[index - 1].focus();
                inputs[index - 1].value = '';
            }
        });

        input.addEventListener('paste', (e) => {
            e.preventDefault();
            const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            text.split('').forEach((char, i) => {
                if (inputs[i]) inputs[i].value = char;
            });
            if (text.length === 6) {
                setTimeout(() => document.getElementById('verify-btn').click(), 100);
            }
        });
    });

    // Register
    document.getElementById('register-btn').addEventListener('click', async () => {
        const displayName = document.getElementById('reg-name').value.trim();
        const username = document.getElementById('reg-username').value.trim().replace('@', '');
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;

        if (!displayName || !username || !email || !password) {
            showAuthError('Заполните все поля');
            return;
        }
        if (password.length < 6) {
            showAuthError('Пароль должен быть не менее 6 символов');
            return;
        }

        setAuthLoading(true);
        clearAuthError();

        try {
            const data = await api.register({ display_name: displayName, username, email, password });
            if (data.access_token) {
                api.setToken(data.access_token);
                localStorage.setItem('user', JSON.stringify(data.user));
                window.currentUser = data.user;
                startApp(data.user);
                showToast('Добро пожаловать! 🎉');
            } else {
                pendingEmail = email;
                showVerify();
                showToast('Код подтверждения отправлен на ' + email);
                // В демонстрационных целях, если нет реального SMTP, код придет в консоль браузера (имитация)
                console.log("DEBUG: Код подтверждения отправлен на сервер. Проверьте консоль сервера.");
            }
        } catch (e) {
            showAuthError(e.message);
        } finally {
            setAuthLoading(false);
        }
    });

    // Verify
    document.getElementById('verify-btn').addEventListener('click', async () => {
        const code = ['c1','c2','c3','c4','c5','c6']
            .map(id => document.getElementById(id).value)
            .join('');

        if (code.length !== 6) {
            showAuthError('Введите 6-значный код');
            return;
        }

        setAuthLoading(true);
        clearAuthError();

        try {
            const data = await api.verify(pendingEmail, code);
            api.setToken(data.access_token);
            localStorage.setItem('user', JSON.stringify(data.user));
            window.currentUser = data.user;
            startApp(data.user);
        } catch (e) {
            showAuthError(e.message);
            ['c1','c2','c3','c4','c5','c6'].forEach(id => {
                document.getElementById(id).value = '';
            });
            document.getElementById('c1').focus();
        } finally {
            setAuthLoading(false);
        }
    });

    // Login
    document.getElementById('login-btn').addEventListener('click', async () => {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;

        if (!email || !password) {
            showAuthError('Введите email и пароль');
            return;
        }

        setAuthLoading(true);
        clearAuthError();

        try {
            const data = await api.login(email, password);
            api.setToken(data.access_token);
            localStorage.setItem('user', JSON.stringify(data.user));
            window.currentUser = data.user;
            startApp(data.user);
        } catch (e) {
            showAuthError(e.message);
        } finally {
            setAuthLoading(false);
        }
    });

    // Enter key
    document.getElementById('login-password').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('login-btn').click();
    });

    document.getElementById('reg-password').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('register-btn').click();
    });
});