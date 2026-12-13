(() => {
  "use strict";
  const boot = () => {
    const cloud = document.getElementById("qq-cloud-companion");
    if (!cloud || cloud.dataset.enhanced === "true") return;
    cloud.dataset.enhanced = "true";

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)") || { matches: false };
    const animationNames = [
      "is-stretching", "is-squished", "is-spinning", "is-sneezing",
      "is-dancing", "is-peeking", "is-wobbling", "is-zooming", "is-bouncy"
    ];
    const durations = {
      "is-stretching": 1100, "is-squished": 850, "is-spinning": 900,
      "is-sneezing": 800, "is-dancing": 1500, "is-peeking": 1200,
      "is-wobbling": 1100, "is-zooming": 900, "is-bouncy": 1000
    };
    const replies = [
      "Пух! Я тут.", "Кажется, у меня появилась идея.", "О, интересный вопрос!",
      "Сейчас распутаем эту загадку.", "Я сегодня особенно пушистое.", "Дай-ка подумать.",
      "Кажется, ветер переменился.", "У меня всё под контролем. Почти.",
      "Не спеши — разберёмся спокойно.", "Я принёс немного облачного настроения.",
      "Так, включаю режим сообразительности.", "Осторожно, сейчас будет умная мысль!",
      "Мне нравится, когда мы что-то выясняем.", "Проверим это по надёжным источникам.",
      "Хм… тут есть маленький нюанс.", "Я не волшебник, но стараюсь.",
      "Поймал мысль! Она почти не ускользнула.", "Всё, собрался в кучку. То есть в тучку!"
    ];
    const random = list => list[Math.floor(Math.random() * list.length)];
    let gesture = null;
    let animationTimer = 0;
    let captionTimer = 0;
    let idleTimer = 0;
    let stormTimer = 0;
    let raf = 0;
    const marks = [];

    function say(message) {
      const caption = cloud.querySelector(".qq-cloud-caption");
      if (!caption) return;
      caption.textContent = message;
      caption.classList.add("show");
      clearTimeout(captionTimer);
      captionTimer = setTimeout(() => caption.classList.remove("show"), 2300);
    }

    function playAnimation(name) {
      if (!animationNames.includes(name)) return false;
      cloud.classList.remove(...animationNames);
      void cloud.offsetWidth;
      cloud.classList.add(name);
      clearTimeout(animationTimer);
      animationTimer = setTimeout(() => cloud.classList.remove(name), durations[name] || 1000);
      return true;
    }

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function triggerStormStrike(x, y) {
      const px = clamp(Number(x) || innerWidth / 2, 18, innerWidth - 18);
      const py = clamp(Number(y) || innerHeight * .72, 90, innerHeight - 22);
      cloud.classList.add("is-storm");
      clearTimeout(stormTimer);
      stormTimer = setTimeout(() => cloud.classList.remove("is-storm"), 6200);

      const mark = document.createElement("span");
      mark.className = "qq-cloud-scorch";
      mark.setAttribute("aria-hidden", "true");
      mark.style.left = (px - 34) + "px";
      mark.style.top = (py - 8) + "px";
      document.body.append(mark);
      marks.push(mark);
      while (marks.length > 6) marks.shift()?.remove();
      setTimeout(() => mark.classList.add("is-fading"), 116000);
      setTimeout(() => {
        mark.remove();
        const index = marks.indexOf(mark);
        if (index >= 0) marks.splice(index, 1);
      }, 120000);

      const bolt = document.createElement("span");
      bolt.className = "qq-cloud-lightning-bolt";
      bolt.setAttribute("aria-hidden", "true");
      bolt.style.left = (px - 25) + "px";
      bolt.style.top = (py - 108) + "px";
      document.body.append(bolt);
      requestAnimationFrame(() => bolt.classList.add("is-active"));
      setTimeout(() => bolt.remove(), 850);

      if (!reducedMotion.matches) {
        const flash = document.createElement("span");
        flash.className = "qq-cloud-lightning-flash";
        flash.setAttribute("aria-hidden", "true");
        document.body.append(flash);
        setTimeout(() => flash.remove(), 360);
        document.documentElement.classList.remove("qq-cloud-shake");
        void document.documentElement.offsetWidth;
        document.documentElement.classList.add("qq-cloud-shake");
        setTimeout(() => document.documentElement.classList.remove("qq-cloud-shake"), 460);
      }
      playAnimation("is-wobbling");
      say(random(["Ой! Кажется, я вызвал грозу.", "Тучка активирована!", "Молния! След останется ненадолго.", "Вот это был разряд!"]));
      return true;
    }

    function fling(vx, vy) {
      if (raf) cancelAnimationFrame(raf);
      let x = cloud.offsetLeft;
      let y = cloud.offsetTop;
      let last = 0;
      let velocityX = clamp(vx, -1800, 1800);
      let velocityY = clamp(vy, -1400, 1400);
      const width = cloud.offsetWidth || 80;
      const height = cloud.offsetHeight || 66;
      const step = now => {
        if (!last) last = now;
        const dt = Math.min(.035, (now - last) / 1000);
        last = now;
        x += velocityX * dt;
        y += velocityY * dt;
        const maxX = Math.max(8, innerWidth - width - 8);
        const maxY = Math.max(68, innerHeight - height - 12);
        if (x <= 8 || x >= maxX) velocityX *= -.62;
        if (y <= 68 || y >= maxY) velocityY *= -.58;
        x = clamp(x, 8, maxX);
        y = clamp(y, 68, maxY);
        cloud.style.left = x + "px";
        cloud.style.top = y + "px";
        const damping = Math.exp(-2.8 * dt);
        velocityX *= damping;
        velocityY *= damping;
        if (Math.hypot(velocityX, velocityY) < 52) {
          raf = 0;
          triggerStormStrike(x + width * .52, y + height * .78);
          return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    cloud.addEventListener("pointerdown", event => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      gesture = {
        x: event.clientX, y: event.clientY,
        lastX: event.clientX, lastY: event.clientY,
        lastAt: performance.now(), vx: 0, vy: 0, moved: false
      };
      cloud.classList.add("is-dragging");
    }, { passive: true });

    cloud.addEventListener("pointermove", event => {
      if (!gesture) return;
      const now = performance.now();
      const dx = event.clientX - gesture.lastX;
      const dy = event.clientY - gesture.lastY;
      const elapsed = Math.max(8, now - gesture.lastAt);
      gesture.vx = dx / elapsed * 1000;
      gesture.vy = dy / elapsed * 1000;
      gesture.lastX = event.clientX;
      gesture.lastY = event.clientY;
      gesture.lastAt = now;
      if (Math.abs(event.clientX - gesture.x) + Math.abs(event.clientY - gesture.y) > 8) gesture.moved = true;
      const stretch = clamp((Math.abs(dx) + Math.abs(dy)) / 65, 0, .22);
      cloud.style.setProperty("--qq-cloud-stretch-x", String(1 + stretch));
      cloud.style.setProperty("--qq-cloud-stretch-y", String(1 - stretch * .62));
      cloud.style.setProperty("--qq-cloud-tilt", clamp(dx * .16, -13, 13) + "deg");
    }, { passive: true });

    const finishGesture = cancelled => {
      if (!gesture) return;
      const finished = gesture;
      gesture = null;
      cloud.classList.remove("is-dragging");
      cloud.style.removeProperty("--qq-cloud-stretch-x");
      cloud.style.removeProperty("--qq-cloud-stretch-y");
      cloud.style.removeProperty("--qq-cloud-tilt");
      if (cancelled || !finished.moved) return;
      const speed = Math.hypot(finished.vx, finished.vy);
      if (speed >= 360) {
        playAnimation("is-spinning");
        say(random(replies));
        fling(finished.vx, finished.vy);
      } else {
        playAnimation("is-squished");
        say(random(["Ох, растянулся!", "Пружинка на месте.", "Ха! Я снова круглый.", "Пух-пух, вернулся!"]));
      }
    };
    cloud.addEventListener("pointerup", () => finishGesture(false));
    cloud.addEventListener("pointercancel", () => finishGesture(true));

    function scheduleIdle() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (!document.hidden && !reducedMotion.matches && !gesture &&
            !document.querySelector(".qq-cloud-chat-overlay:not([hidden])")) {
          playAnimation(random(animationNames));
          if (Math.random() < .72) say(random(replies));
        }
        scheduleIdle();
      }, 17000 + Math.random() * 11000);
    }

    const api = window.QQCloudCompanion || (window.QQCloudCompanion = {});
    api.playAnimation = playAnimation;
    api.say = say;
    api.triggerStormStrike = triggerStormStrike;
    api.getAnimationNames = () => [...animationNames];
    window.addEventListener("pagehide", () => {
      clearTimeout(idleTimer);
      clearTimeout(animationTimer);
      clearTimeout(captionTimer);
      clearTimeout(stormTimer);
      if (raf) cancelAnimationFrame(raf);
    }, { once: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearTimeout(idleTimer);
      else scheduleIdle();
    });
    scheduleIdle();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();