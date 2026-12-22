/* ホーム画面から開いたか（body の高さの決め方を変える） */
(function () { try { if (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches) document.documentElement.classList.add('app'); } catch (e) {} })();
