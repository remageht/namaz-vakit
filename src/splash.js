
// Страховка: splash декоративный и не должен блокировать приложение даже при сбое основного скрипта
setTimeout(function () {
  var s = document.getElementById('splash');
  if (s && !s.classList.contains('sp-hide')) {
    s.classList.add('sp-hide');
    document.body.classList.remove('splashing');
    document.body.classList.add('revealed');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 800);
  }
}, 4000);
