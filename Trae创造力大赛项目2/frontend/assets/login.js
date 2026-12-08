(() => {
  const form = document.getElementById('login-form');
  if (!form) return;

  const email = document.getElementById('login-email');
  const password = document.getElementById('login-password');
  const feedback = document.getElementById('login-feedback');
  const emailError = document.getElementById('email-error');
  const passwordError = document.getElementById('password-error');
  let method = 'email';

  const setError = (input, messageNode, message) => {
    messageNode.textContent = message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  };

  document.querySelectorAll('[data-login-method]').forEach(button => {
    button.addEventListener('click', () => {
      method = button.dataset.loginMethod;
      document.querySelectorAll('[data-login-method]').forEach(tab => {
        const active = tab === button;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      const passwordField = document.querySelector('[data-field="password"]');
      const forgotButton = document.querySelector('[data-action="forgot-password"]');
      const remember = document.querySelector('.remember-option');
      const submit = document.querySelector('.login-submit');
      if (method === 'code') {
        passwordField.hidden = true;
        remember.hidden = true;
        forgotButton.hidden = true;
        submit.textContent = '发送登录验证码';
        email.autocomplete = 'email';
        feedback.textContent = '验证码登录暂为界面演示，尚未连接邮件服务。';
      } else {
        passwordField.hidden = false;
        remember.hidden = false;
        forgotButton.hidden = false;
        submit.textContent = '登录';
        feedback.textContent = '';
      }
    });
  });

  document.querySelector('[data-action="toggle-password"]').addEventListener('click', event => {
    const button = event.currentTarget;
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    button.textContent = visible ? '隐藏' : '显示';
    button.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
    button.setAttribute('aria-pressed', String(visible));
  });

  email.addEventListener('blur', () => {
    if (!email.value.trim()) setError(email, emailError, '请输入邮箱地址');
    else if (!email.validity.valid) setError(email, emailError, '请检查邮箱格式');
    else setError(email, emailError, '');
  });
  password.addEventListener('blur', () => {
    if (method !== 'email') return;
    if (!password.value) setError(password, passwordError, '请输入登录密码');
    else if (password.value.length < 8) setError(password, passwordError, '密码至少需要 8 个字符');
    else setError(password, passwordError, '');
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    feedback.classList.remove('success');
    let valid = true;
    if (!email.value.trim()) {
      setError(email, emailError, '请输入邮箱地址'); valid = false;
    } else if (!email.validity.valid) {
      setError(email, emailError, '请检查邮箱格式'); valid = false;
    } else setError(email, emailError, '');

    if (method === 'email') {
      if (!password.value) { setError(password, passwordError, '请输入登录密码'); valid = false; }
      else if (password.value.length < 8) { setError(password, passwordError, '密码至少需要 8 个字符'); valid = false; }
      else setError(password, passwordError, '');
    }

    if (!valid) {
      feedback.textContent = '请先修正表单中的信息。';
      (email.getAttribute('aria-invalid') === 'true' ? email : password).focus();
      return;
    }
    feedback.classList.add('success');
    feedback.textContent = method === 'code'
      ? '邮箱验证码服务尚未接入，当前不会发送邮件。'
      : '登录服务尚未接入，当前不会提交或保存账号信息。';
  });

  document.querySelector('[data-action="forgot-password"]').addEventListener('click', () => {
    feedback.classList.remove('success');
    feedback.textContent = email.value.trim()
      ? `密码重置服务尚未接入。后续可为 ${email.value.trim()} 发送重置邮件。`
      : '请先输入邮箱地址，再进行密码重置。';
    if (!email.value.trim()) email.focus();
  });

  document.querySelector('[data-action="guest"]').addEventListener('click', () => {
    window.location.href = 'index.html';
  });

  document.querySelector('[data-action="signup"]').addEventListener('click', () => {
    feedback.classList.remove('success');
    feedback.textContent = '账户注册服务尚未接入；你可以先以访客身份继续探索。';
  });
})();
