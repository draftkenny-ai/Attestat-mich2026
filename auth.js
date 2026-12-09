/* auth.js — защита страниц + автозаполнение ФИО из аккаунта (РЕЖИМ ДИАГНОСТИКИ) */
(function () {
  const KEY = 'mich_user';
  const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzbjmYk6lzqYcDAnsJZTqxuRO5vVcZs5Q9MlPbtPK9gEnMlEWFpJpq3FtQsdi_cPR4y/exec';

  const page = location.pathname.split('/').pop() || 'index.html';
  const isRegisterPage = page === 'register.html';
  const isAdminPage    = page === 'admin.html';

  if (isRegisterPage || isAdminPage) return;

  const isIframe = window.top !== window.self;

  document.documentElement.style.display = 'none';

  function goToLogin(reason) {
    alert('ВЫХОД НА СТРАНИЦУ ВХОДА!\nПричина: ' + reason);
    try { localStorage.removeItem(KEY); } catch(e) {}
    if (isIframe) window.top.location.href = 'register.html';
    else location.replace('register.html');
  }

  let user = null;
  try { user = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch(e) {}

  if (!user) {
    goToLogin('В localStorage нет данных пользователя (mich_user). Вы не авторизованы.');
    return;
  }

  if (user.status !== 'approved') {
    goToLogin('Статус пользователя в localStorage не "approved" (равен: ' + user.status + ').');
    return;
  }

  let redirected = false;
  const redirectToLogin = (reason) => {
    if (redirected) return;
    redirected = true;
    goToLogin(reason || 'Google не подтвердил сессию (valid: false) или истекло время ожидания.');
  };

  const timeoutId = setTimeout(() => {
    redirectToLogin('Превышено время ожидания ответа от Google (8 секунд).');
  }, 8000);

  const cbName = 'cb_auth_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  window[cbName] = (data) => {
    clearTimeout(timeoutId);
    delete window[cbName];
    
    console.log('ОТВЕТ ОТ GOOGLE:', data);

    if (data && data.valid) {
      if (data.access !== undefined) {
        user.access = data.access;
        localStorage.setItem(KEY, JSON.stringify(user));
      }
      
      document.documentElement.style.display = 'block';
      setupPage(user);
    } else {
      redirectToLogin('Google ответил, что сессия недействительна. Проверьте статус (approved) и токен в Таблице.');
    }
  };

  const s = document.createElement('script');
  s.src = `${WEB_APP_URL}?action=checkSession&userId=${encodeURIComponent(user.id)}&token=${encodeURIComponent(user.token)}&callback=${cbName}`;
  s.onerror = () => redirectToLogin('Ошибка сети при запросе к Google Apps Script.');
  document.body.appendChild(s);

  function setupPage(user) {
    window.MICH_USER = user;

    function checkAccess(topicId) {
      if (!user.access) return false;
      if (user.access.all === true) return true;
      if (topicId === 'final-attestation' && user.access.final_all === true) return true;
      if (topicId.startsWith('lec_') && user.access.lec_all === true) return true;
      if (!topicId.startsWith('lec_') && topicId !== 'final-attestation' && user.access.test_all === true) return true;
      return user.access[topicId] === true;
    }

    const testPages = [
      'test1.html', 'test2.html', 'test3.html', 
      'service.html', 
      'alco1.html', 'alco2.html', 'alco3.html', 
      'beer1.html', 'tincture1.html', 
      'reg-bar-test.html', 'reg-urv-test.html', 'reg-tincture-test.html', 
      'reg-compliments-test.html', 
      'reg-nonpayers-test.html',
      'final-attestation.html'
    ];
    
    if (testPages.includes(page)) {
      const topicId = page.replace('.html', '');
      if (!checkAccess(topicId)) {
        alert('⛔ У вас нет доступа к этому тесту.');
        if (isIframe) window.top.location.href = 'index.html';
        else location.replace('index.html');
        return;
      }
    }

    const initUI = () => {
      const nameInput = document.getElementById('userName');
      if (nameInput) {
        nameInput.value = user.name;
        nameInput.readOnly = true;
        nameInput.style.background = '#f0f2f5';
        nameInput.style.cursor = 'not-allowed';
        const hint = nameInput.parentElement.querySelector('.hint');
        if (hint) hint.textContent = `Вы вошли как ${user.name} · ${user.bar || ''}`;
      }

      if (!isIframe && (page === 'index.html' || page === '')) {
        const allCards = document.querySelectorAll('a.card');
        allCards.forEach(card => {
          const href = card.getAttribute('href') || '';
          let topicId = card.getAttribute('data-topic'); 
          
          if (!topicId && href.includes('.html')) {
            topicId = href.replace('.html', '');
          }

          if (topicId) {
            if (!checkAccess(topicId)) {
              card.style.opacity = '0.5';
              card.style.pointerEvents = 'none';
              card.style.filter = 'grayscale(1)';
              const badge = card.querySelector('.timer-badge') || card.querySelector('.meta span');
              if (badge) {
                badge.textContent = '🔒 Нет доступа';
                badge.style.background = '#fee2e2';
                badge.style.color = '#991b1b';
              }
            }
          }
        });
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initUI);
    } else {
      initUI();
    }
  }
})();
