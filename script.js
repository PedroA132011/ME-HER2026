(() => {
  const TOTAL_SLIDES = 8;
  const SLIDE_THEMES = ["crimson", "dark", "cream", "plum", "crimson-deep", "scarlet", "cream", "dark-end"];
  const TRACKS = [
    { title: "Loverboy", artist: "A-Wall", src: "assets/audio/01-loverboy.mp3" },
    { title: "Me Chamando de Paixão", artist: "Jorge Ben Jor", src: "assets/audio/02-me-chamando-de-paixao.mp3" },
    { title: "Made In Japan", artist: "Buck Owens", src: "assets/audio/03-made-in-japan.mp3" },
    { title: "Harvey", artist: "Her's", src: "assets/audio/04-harvey.mp3" },
    { title: "For the First Time", artist: "Mac DeMarco", src: "assets/audio/05-for-the-first-time.mp3" }
  ];

  const retroStage = document.getElementById("retro-stage");
  const track = document.getElementById("slides-track");
  const viewport = document.getElementById("slides-viewport");
  const slides = Array.from(document.querySelectorAll(".slide"));
  const chapterButtons = Array.from(document.querySelectorAll(".chapter-item"));
  const themeMeta = document.getElementById("theme-color-meta");
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  let currentIndex = 0;
  let prefersReducedMotion = reducedMotionQuery.matches;
  let lastSecond = -1;
  let ambientTweens = [];
  let lastFocusedElement = null;
  let restartCanvasLoop = null;
  let spawnHeartBurst = null;
  let isMusicPlaying = false;
  let audioApi = null;

  if (typeof reducedMotionQuery.addEventListener === "function") {
    reducedMotionQuery.addEventListener("change", (event) => {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion) {
        clearAmbientTweens();
      } else {
        updateAmbientTweensForSlide(currentIndex);
        if (typeof restartCanvasLoop === "function") restartCanvasLoop();
      }
    });
  }

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function formatTime(secs) {
    if (!Number.isFinite(secs) || secs < 0) return "0:00";
    const total = Math.floor(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${pad2(s)}`;
  }

  function initIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
      return;
    }
    const fallbacks = {
      "arrow-right": "→",
      "arrow-left": "←",
      "rotate-ccw": "↻",
      "x": "×",
      "play": "▶",
      "pause": "❚❚",
      "skip-back": "⏮",
      "skip-forward": "⏭",
      "volume-2": "🔊",
      "list-music": "♫",
      "heart": "♥"
    };
    document.querySelectorAll("[data-lucide]").forEach((el) => {
      const name = el.getAttribute("data-lucide");
      if (fallbacks[name]) {
        el.replaceWith(document.createTextNode(fallbacks[name]));
      }
    });
  }

  function buildProgressBars() {
    slides.forEach((slide, slideIdx) => {
      const container = slide.querySelector(".progress-segments");
      if (!container) return;

      for (let i = 0; i < TOTAL_SLIDES; i++) {
        const seg = document.createElement("button");
        seg.type = "button";
        seg.className = "progress-seg" + (i === slideIdx ? " is-active" : "");
        seg.setAttribute("aria-label", `Ir para capítulo ${pad2(i + 1)}`);
        seg.addEventListener("click", () => goToSlide(i));
        container.appendChild(seg);
      }
    });
  }

  function buildConcentricHearts() {
    const group = document.getElementById("concentric-hearts");
    if (!group) return;

    const svgNS = "http://www.w3.org/2000/svg";
    const basePath =
      "M120 184 C120 184 22 126 22 68 C22 36 46 16 74 16 C93 16 110 26 120 40 C130 26 147 16 166 16 C194 16 218 36 218 68 C218 126 120 184 120 184 Z";
    const cx = 120;
    const cy = 92;
    const rings = 11;

    for (let i = 0; i < rings; i++) {
      const scale = 1 - i * 0.068;
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", basePath);
      path.setAttribute(
        "transform",
        `translate(${cx}, ${cy}) scale(${scale.toFixed(3)}) translate(${-cx}, ${-cy})`
      );
      path.setAttribute("stroke-opacity", (0.28 + (rings - i) * 0.025).toFixed(2));
      group.appendChild(path);
    }
  }

  function buildRadarRings() {
    const group = document.getElementById("radar-circles");
    if (!group) return;

    const svgNS = "http://www.w3.org/2000/svg";
    for (let r = 34; r <= 122; r += 6) {
      const circle = document.createElementNS(svgNS, "circle");
      circle.setAttribute("cx", "140");
      circle.setAttribute("cy", "140");
      circle.setAttribute("r", String(r));
      group.appendChild(circle);
    }
  }

  function clearSlideEntrance(index) {
    if (typeof window.gsap === "undefined") return;
    const slide = slides[index];
    if (!slide) return;
    const els = slide.querySelectorAll(
      ".eyebrow, .display-title, .since-label, .meta-pair, .meta-center, .retro-row, .vinyl-stage, .chat-frame, .stat-card, .film-photo, .ticket, .chromatic-card, .letter-card, .finale-stage, .cream-ribbon, .serif-quote, .date-row, .registro-line, .pending-note, .end-side, .letter-scroll p"
    );
    window.gsap.killTweensOf(els);
    window.gsap.set(els, { clearProps: "transform,opacity" });
  }

  function animateSlideEntrance(index) {
    if (prefersReducedMotion || typeof window.gsap === "undefined") return;
    const slide = slides[index];
    if (!slide) return;

    const gsap = window.gsap;
    const headEls = slide.querySelectorAll(
      ".eyebrow, .display-title, .since-label, .meta-pair, .meta-center, .retro-row"
    );
    const featureEls = slide.querySelectorAll(
      ".vinyl-stage, .chat-frame, .stat-card, .film-photo, .ticket, .chromatic-card, .letter-card, .finale-stage"
    );
    const footEls = slide.querySelectorAll(
      ".cream-ribbon, .serif-quote, .date-row, .registro-line, .pending-note, .end-side"
    );
    const letterLines = slide.querySelectorAll(".letter-scroll p");

    gsap.killTweensOf([...headEls, ...featureEls, ...footEls, ...letterLines]);

    const tl = gsap.timeline({ defaults: { ease: "power3.out", overwrite: "auto" } });
    if (headEls.length) {
      tl.fromTo(
        headEls,
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.36, stagger: 0.04, clearProps: "transform,opacity" }
      );
    }
    if (featureEls.length) {
      tl.fromTo(
        featureEls,
        { y: 16, scale: 0.97, opacity: 0 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          duration: 0.44,
          stagger: 0.045,
          clearProps: "transform,opacity"
        },
        "-=0.22"
      );
    }
    if (letterLines.length) {
      tl.fromTo(
        letterLines,
        { y: 8, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.36, stagger: 0.055, clearProps: "transform,opacity" },
        "-=0.22"
      );
    }
    if (footEls.length) {
      tl.fromTo(
        footEls,
        { y: 10, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.35, stagger: 0.04, clearProps: "transform,opacity" },
        "-=0.24"
      );
    }
  }

  function clearAmbientTweens() {
    ambientTweens.forEach((tw) => {
      if (tw && typeof tw.kill === "function") tw.kill();
    });
    ambientTweens = [];
  }

  function createLubDubTween(target, origin) {
    const gsap = window.gsap;
    const tl = gsap.timeline({ repeat: -1, repeatDelay: isMusicPlaying ? 0.35 : 0.95 });
    const base = origin ? { transformOrigin: origin } : {};
    tl.to(target, { ...base, scale: isMusicPlaying ? 1.11 : 1.05, duration: 0.14, ease: "power2.out" })
      .to(target, { ...base, scale: 1.01, duration: 0.13, ease: "power2.in" })
      .to(target, { ...base, scale: isMusicPlaying ? 1.07 : 1.03, duration: 0.14, ease: "power2.out" })
      .to(target, { ...base, scale: 1, duration: 0.28, ease: "power2.inOut" });
    return tl;
  }

  function updateAmbientTweensForSlide(index) {
    clearAmbientTweens();
    if (prefersReducedMotion || document.hidden || typeof window.gsap === "undefined") return;
    const gsap = window.gsap;

    if (index === 0) {
      const plusChip = document.querySelector(".plus-chip");
      if (plusChip) {
        ambientTweens.push(
          gsap.to(plusChip, {
            rotation: 90,
            duration: 5.5,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut"
          })
        );
      }
    } else if (index === 4) {
      const tickets = document.querySelectorAll(".ticket");
      if (tickets.length) {
        ambientTweens.push(
          gsap.to(tickets, {
            y: -3,
            duration: 2.4,
            stagger: 0.35,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut"
          })
        );
      }
    } else if (index === 5) {
      const heartCardSvg = document.querySelector(".chromatic-heart");
      if (heartCardSvg) {
        ambientTweens.push(createLubDubTween(heartCardSvg, "50% 48%"));
      }
    } else if (index === 6) {
      const waxSeal = document.querySelector(".wax-seal");
      if (waxSeal) {
        gsap.set(waxSeal, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
        ambientTweens.push(
          gsap.to(waxSeal, {
            scale: 1.06,
            duration: 2.4,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut"
          })
        );
      }
    } else if (index === 7) {
      const radarCircles = document.getElementById("radar-circles");
      if (radarCircles) {
        ambientTweens.push(
          gsap.to(radarCircles, {
            rotation: 360,
            transformOrigin: "140px 140px",
            duration: 46,
            repeat: -1,
            ease: "none"
          })
        );
      }
      const finaleHeart = document.getElementById("finale-heart");
      if (finaleHeart) {
        ambientTweens.push(createLubDubTween(finaleHeart, "140px 132px"));
      }
    }
  }

  function resetParallax() {
    slides.forEach((slide) => {
      const target = slide.querySelector(
        ".vinyl-disc, .chat-frame, .counter-grid, .filmstrip, .tickets-stack, .chromatic-card, .letter-card, .finale-stage"
      );
      if (target) target.style.transform = "";
    });
  }

  function applyDragParallax(dx, width) {
    if (prefersReducedMotion || !width) return;
    const ratio = Math.max(-1, Math.min(1, dx / width));
    const activeSlide = slides[currentIndex];
    if (!activeSlide) return;
    const target = activeSlide.querySelector(
      ".vinyl-disc, .chat-frame, .counter-grid, .filmstrip, .tickets-stack, .chromatic-card, .letter-card, .finale-stage"
    );
    if (target) {
      target.style.transform = `translate3d(${(ratio * 18).toFixed(1)}px, 0, 0)`;
    }
  }

  function goToSlide(index, { animateEntrance = true } = {}) {
    const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, index));
    const prevIndex = currentIndex;
    const changed = clamped !== prevIndex;
    currentIndex = clamped;

    if (changed) {
      clearSlideEntrance(prevIndex);
    }

    track.classList.remove("is-dragging");
    track.style.transform = `translate3d(-${clamped * 100}%, 0, 0)`;
    resetParallax();

    if (retroStage) {
      retroStage.setAttribute("data-theme-mode", SLIDE_THEMES[clamped] || "crimson");
    }

    chapterButtons.forEach((btn, idx) => {
      btn.classList.toggle("is-active", idx === clamped);
    });

    const activeSlide = slides[clamped];
    if (activeSlide && themeMeta) {
      const color = activeSlide.getAttribute("data-theme");
      if (color) themeMeta.setAttribute("content", color);
    }
    if (activeSlide) {
      activeSlide.scrollTop = 0;
    }

    if (audioApi && typeof audioApi.closeDrawer === "function") {
      audioApi.closeDrawer();
    }

    updateAmbientTweensForSlide(clamped);
    if (animateEntrance && changed) {
      animateSlideEntrance(clamped);
    }
  }

  function bindNavigation() {
    document.querySelectorAll("[data-next]").forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        // On slide 01 ("Começar"), start the soundtrack automatically if not yet started
        if (idx === 0 && audioApi) {
          audioApi.startIfUnstarted();
        }
        goToSlide(currentIndex + 1);
      });
    });

    document.querySelectorAll("[data-prev]").forEach((btn) => {
      btn.addEventListener("click", () => goToSlide(currentIndex - 1));
    });

    document.querySelectorAll("[data-restart]").forEach((btn) => {
      btn.addEventListener("click", () => goToSlide(0));
    });

    chapterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = Number(btn.getAttribute("data-go-slide"));
        if (Number.isInteger(target)) goToSlide(target);
      });
    });

    document.addEventListener("keydown", (event) => {
      const lightbox = document.getElementById("lightbox");
      if (lightbox && !lightbox.hidden) {
        if (event.key === "Escape") closeLightbox();
        return;
      }
      if (event.key === "Escape" && audioApi && typeof audioApi.closeDrawer === "function") {
        audioApi.closeDrawer();
      }
      if (event.target && ["INPUT", "TEXTAREA"].includes(event.target.tagName)) return;
      if (event.key === "ArrowRight") goToSlide(currentIndex + 1);
      if (event.key === "ArrowLeft") goToSlide(currentIndex - 1);
    });

    let touchStartX = 0;
    let touchStartY = 0;
    let tracking = false;
    let horizontalLocked = false;

    viewport.addEventListener(
      "touchstart",
      (event) => {
        if (event.touches.length !== 1) return;
        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;
        tracking = true;
        horizontalLocked = false;
      },
      { passive: true }
    );

    viewport.addEventListener(
      "touchmove",
      (event) => {
        if (!tracking || event.touches.length !== 1) return;
        const dx = event.touches[0].clientX - touchStartX;
        const dy = event.touches[0].clientY - touchStartY;

        if (!horizontalLocked) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
            horizontalLocked = true;
            track.classList.add("is-dragging");
          } else if (Math.abs(dy) > 12) {
            tracking = false;
            return;
          }
        }

        if (horizontalLocked) {
          const width = viewport.clientWidth || 375;
          let effectiveDx = dx;
          if ((currentIndex === 0 && dx > 0) || (currentIndex === TOTAL_SLIDES - 1 && dx < 0)) {
            effectiveDx = dx * 0.28;
          }
          const basePx = -currentIndex * width;
          track.style.transform = `translate3d(${(basePx + effectiveDx).toFixed(1)}px, 0, 0)`;
          applyDragParallax(effectiveDx, width);
        }
      },
      { passive: true }
    );

    viewport.addEventListener(
      "touchend",
      (event) => {
        if (!tracking || event.changedTouches.length !== 1) return;
        const dx = event.changedTouches[0].clientX - touchStartX;
        const dy = event.changedTouches[0].clientY - touchStartY;
        tracking = false;

        if (horizontalLocked && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) {
            goToSlide(currentIndex + 1);
          } else {
            goToSlide(currentIndex - 1);
          }
        } else {
          goToSlide(currentIndex, { animateEntrance: false });
        }
        horizontalLocked = false;
      },
      { passive: true }
    );
  }

  function updateElapsedCounter() {
    const start = new Date(2025, 10, 23, 0, 0, 0); // 23/11/2025 00:00:00
    const now = new Date();
    if (now < start) return;

    let years = now.getFullYear() - start.getFullYear();
    let months = now.getMonth() - start.getMonth();
    let days = now.getDate() - start.getDate();
    let hours = now.getHours() - start.getHours();
    let minutes = now.getMinutes() - start.getMinutes();
    let seconds = now.getSeconds() - start.getSeconds();

    if (seconds < 0) {
      seconds += 60;
      minutes -= 1;
    }
    if (minutes < 0) {
      minutes += 60;
      hours -= 1;
    }
    if (hours < 0) {
      hours += 24;
      days -= 1;
    }
    if (days < 0) {
      const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      days += prevMonthDays;
      months -= 1;
    }
    if (months < 0) {
      months += 12;
      years -= 1;
    }

    document.getElementById("cnt-years").textContent = pad2(years);
    document.getElementById("cnt-months").textContent = pad2(months);
    document.getElementById("cnt-days").textContent = pad2(days);
    document.getElementById("cnt-hours").textContent = pad2(hours);
    document.getElementById("cnt-minutes").textContent = pad2(minutes);

    const secEl = document.getElementById("cnt-seconds");
    secEl.textContent = pad2(seconds);
    if (seconds !== lastSecond && !prefersReducedMotion && lastSecond !== -1) {
      secEl.classList.remove("is-ticking");
      void secEl.offsetWidth;
      secEl.classList.add("is-ticking");
    }
    lastSecond = seconds;

    const reg = `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()} • ${pad2(
      now.getHours()
    )}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
    document.getElementById("registro-line").textContent = `REGISTRO DE ${reg}`;
  }

  /* ================= HOWLER.JS 5-TRACK PLAYER (PC + MOBILE) ================= */
  function initAudioPlayer() {
    const vinyl = document.getElementById("vinyl-disc");
    const miniVinyl = document.getElementById("desktop-mini-vinyl");
    const eqBars = document.getElementById("desktop-eq");
    const desktopHeart = document.getElementById("desktop-heart-pulse");
    const mobileHeart = document.getElementById("mobile-heart-pulse");
    const toggles = Array.from(document.querySelectorAll("[data-audio-toggle]"));
    const prevBtns = Array.from(document.querySelectorAll("[data-track-prev]"));
    const nextBtns = Array.from(document.querySelectorAll("[data-track-next]"));

    const desktopTitle = document.getElementById("desktop-track-title");
    const desktopArtist = document.getElementById("desktop-track-artist");
    const desktopCounter = document.getElementById("desktop-track-counter");
    const desktopSeek = document.getElementById("desktop-seek");
    const desktopTimeCur = document.getElementById("desktop-time-cur");
    const desktopTimeDur = document.getElementById("desktop-time-dur");
    const volumeSlider = document.getElementById("volume-slider");
    const muteBtn = document.getElementById("volume-mute-btn");

    const mobileTitle = document.getElementById("mobile-track-title");
    const mobileArtist = document.getElementById("mobile-track-artist");
    const mobileProgressFill = document.getElementById("mobile-progress-fill");
    const mobileVolumeSlider = document.getElementById("mobile-volume-slider");

    const desktopTracklist = document.getElementById("desktop-tracklist");
    const mobileTracklist = document.getElementById("mobile-tracklist");
    const drawer = document.getElementById("mobile-playlist-drawer");
    const drawerToggle = document.getElementById("mobile-playlist-toggle");
    const drawerClose = document.getElementById("mobile-drawer-close");

    let trackIndex = 0;
    let isPlaying = false;
    let userTouchedAudio = false;
    let volumeLevel = 0.7;
    let lastVolumeBeforeMute = 0.7;
    let sound = null;
    let progressTimer = null;
    let isSeeking = false;

    function buildTrackRows(container) {
      if (!container) return;
      container.innerHTML = "";
      TRACKS.forEach((item, idx) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "track-row" + (idx === trackIndex ? " is-active" : "");
        row.setAttribute("role", "listitem");
        row.innerHTML = `
          <span class="track-row-num">${pad2(idx + 1)}</span>
          <span class="track-row-info">
            <span class="track-row-title">${item.title}</span>
            <span class="track-row-artist">${item.artist}</span>
          </span>
          <span class="track-row-badge">${idx === trackIndex && isPlaying ? "♪" : ""}</span>
        `;
        row.addEventListener("click", () => {
          userTouchedAudio = true;
          loadTrack(idx, true);
          closeDrawer();
        });
        container.appendChild(row);
      });
    }

    function refreshTrackUI() {
      const current = TRACKS[trackIndex];
      isMusicPlaying = isPlaying;
      if (desktopTitle) desktopTitle.textContent = current.title;
      if (desktopArtist) desktopArtist.textContent = current.artist;
      if (desktopCounter) desktopCounter.textContent = `${pad2(trackIndex + 1)} / ${pad2(TRACKS.length)}`;
      if (mobileTitle) mobileTitle.textContent = current.title;
      if (mobileArtist) mobileArtist.textContent = current.artist;

      if (vinyl) vinyl.classList.toggle("is-spinning", isPlaying);
      if (miniVinyl) miniVinyl.classList.toggle("is-spinning", isPlaying);
      if (eqBars) eqBars.classList.toggle("is-playing", isPlaying);
      if (desktopHeart) desktopHeart.classList.toggle("is-beating", isPlaying);
      if (mobileHeart) mobileHeart.classList.toggle("is-beating", isPlaying);

      toggles.forEach((btn) => {
        btn.classList.toggle("is-playing", isPlaying);
        btn.setAttribute("aria-pressed", isPlaying ? "true" : "false");
      });

      updateAmbientTweensForSlide(currentIndex);
      buildTrackRows(desktopTracklist);
      buildTrackRows(mobileTracklist);
    }

    function updateProgressUI() {
      if (!sound || isSeeking) return;
      const dur = typeof sound.duration === "function" ? sound.duration() : 0;
      const seekVal = typeof sound.seek === "function" ? sound.seek() : 0;
      const cur = typeof seekVal === "number" ? seekVal : 0;
      const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;

      if (desktopSeek) desktopSeek.value = String(pct);
      if (desktopTimeCur) desktopTimeCur.textContent = formatTime(cur);
      if (desktopTimeDur) desktopTimeDur.textContent = formatTime(dur);
      if (mobileProgressFill) mobileProgressFill.style.width = `${pct.toFixed(2)}%`;
    }

    function startProgressLoop() {
      stopProgressLoop();
      progressTimer = setInterval(updateProgressUI, 400);
    }

    function stopProgressLoop() {
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
    }

    function loadTrack(idx, autoplay) {
      const nextIdx = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
      trackIndex = nextIdx;

      if (sound) {
        sound.off();
        sound.unload();
        sound = null;
      }
      stopProgressLoop();
      if (desktopSeek) desktopSeek.value = "0";
      if (desktopTimeCur) desktopTimeCur.textContent = "0:00";
      if (desktopTimeDur) desktopTimeDur.textContent = "0:00";
      if (mobileProgressFill) mobileProgressFill.style.width = "0%";

      const item = TRACKS[trackIndex];
      if (typeof window.Howl !== "undefined") {
        sound = new window.Howl({
          src: [item.src],
          html5: true,
          volume: volumeLevel,
          onload: updateProgressUI,
          onplay: () => {
            isPlaying = true;
            refreshTrackUI();
            startProgressLoop();
          },
          onpause: () => {
            isPlaying = false;
            refreshTrackUI();
            stopProgressLoop();
          },
          onend: () => {
            loadTrack(trackIndex + 1, true);
          },
          onloaderror: () => {
            isPlaying = false;
            refreshTrackUI();
            stopProgressLoop();
          },
          onplayerror: () => {
            isPlaying = false;
            refreshTrackUI();
            stopProgressLoop();
          }
        });
      } else {
        const nativeAudio = new Audio(item.src);
        nativeAudio.volume = volumeLevel;
        nativeAudio.addEventListener("loadedmetadata", updateProgressUI);
        nativeAudio.addEventListener("ended", () => loadTrack(trackIndex + 1, true));
        sound = {
          play: () =>
            nativeAudio.play().catch(() => {
              isPlaying = false;
              refreshTrackUI();
              stopProgressLoop();
            }),
          pause: () => nativeAudio.pause(),
          unload: () => { nativeAudio.pause(); nativeAudio.src = ""; },
          off: () => {},
          volume: (v) => (v === undefined ? nativeAudio.volume : (nativeAudio.volume = v)),
          duration: () => nativeAudio.duration || 0,
          seek: (t) => (t === undefined ? nativeAudio.currentTime : (nativeAudio.currentTime = t))
        };
      }

      isPlaying = Boolean(autoplay);
      refreshTrackUI();

      if (autoplay && sound) {
        sound.play();
      }
    }

    function toggleAudio() {
      userTouchedAudio = true;
      if (!sound) {
        loadTrack(trackIndex, true);
        return;
      }
      if (!isPlaying) {
        sound.volume(volumeLevel);
        sound.play();
        isPlaying = true;
        refreshTrackUI();
        startProgressLoop();
      } else {
        sound.pause();
        isPlaying = false;
        refreshTrackUI();
        stopProgressLoop();
      }
    }

    function setVolume(nextVal) {
      const clamped = Math.max(0, Math.min(1, Number(nextVal)));
      volumeLevel = clamped;
      if (clamped > 0) lastVolumeBeforeMute = clamped;
      if (volumeSlider) volumeSlider.value = String(clamped);
      if (mobileVolumeSlider) mobileVolumeSlider.value = String(clamped);
      if (muteBtn) {
        const muted = clamped === 0;
        muteBtn.style.opacity = muted ? "0.45" : "1";
        muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
        muteBtn.setAttribute("aria-label", muted ? "Ativar som" : "Silenciar som");
      }
      if (sound) sound.volume(clamped);
    }

    function openDrawer() {
      if (!drawer || !drawerToggle) return;
      drawer.hidden = false;
      drawerToggle.setAttribute("aria-expanded", "true");
    }

    function closeDrawer() {
      if (!drawer || !drawerToggle) return;
      drawer.hidden = true;
      drawerToggle.setAttribute("aria-expanded", "false");
    }

    if (vinyl) vinyl.addEventListener("click", toggleAudio);
    toggles.forEach((btn) => btn.addEventListener("click", toggleAudio));
    prevBtns.forEach((btn) =>
      btn.addEventListener("click", () => {
        userTouchedAudio = true;
        loadTrack(trackIndex - 1, true);
      })
    );
    nextBtns.forEach((btn) =>
      btn.addEventListener("click", () => {
        userTouchedAudio = true;
        loadTrack(trackIndex + 1, true);
      })
    );

    if (desktopSeek) {
      const commitSeek = () => {
        isSeeking = false;
        if (!sound) return;
        const dur = sound.duration();
        if (dur > 0) {
          sound.seek((Number(desktopSeek.value) / 100) * dur);
          updateProgressUI();
        }
      };
      desktopSeek.addEventListener("pointerdown", () => {
        isSeeking = true;
      });
      desktopSeek.addEventListener("input", () => {
        if (!sound) return;
        const dur = sound.duration();
        if (dur > 0 && desktopTimeCur) {
          desktopTimeCur.textContent = formatTime((Number(desktopSeek.value) / 100) * dur);
        }
      });
      desktopSeek.addEventListener("change", commitSeek);
      desktopSeek.addEventListener("pointerup", commitSeek);
    }

    if (volumeSlider) {
      volumeSlider.addEventListener("input", () => setVolume(volumeSlider.value));
    }
    if (mobileVolumeSlider) {
      mobileVolumeSlider.addEventListener("input", () => setVolume(mobileVolumeSlider.value));
    }
    if (muteBtn) {
      muteBtn.addEventListener("click", () => {
        setVolume(volumeLevel > 0 ? 0 : lastVolumeBeforeMute || 0.7);
      });
    }

    if (drawerToggle) {
      drawerToggle.addEventListener("click", () => {
        if (drawer && drawer.hidden) openDrawer();
        else closeDrawer();
      });
    }
    if (drawerClose) {
      drawerClose.addEventListener("click", closeDrawer);
    }

    document.addEventListener("click", (event) => {
      if (!drawer || drawer.hidden) return;
      if (drawer.contains(event.target) || (drawerToggle && drawerToggle.contains(event.target))) return;
      closeDrawer();
    });

    window.addEventListener("pagehide", () => {
      stopProgressLoop();
      if (sound) {
        sound.unload();
        sound = null;
      }
    });

    refreshTrackUI();

    return {
      closeDrawer,
      startIfUnstarted() {
        if (!userTouchedAudio && !isPlaying) {
          userTouchedAudio = true;
          loadTrack(trackIndex, true);
        }
      }
    };
  }

  /* ================= CANVAS API AMBIENT PARTICLES ================= */
  function initAmbientCanvas() {
    const canvas = document.getElementById("ambient-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = null;

    const particles = Array.from({ length: 30 }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.9 + Math.random() * 1.7,
      vx: (Math.random() - 0.5) * 0.00018,
      vy: -0.00014 - Math.random() * 0.00024,
      alpha: 0.14 + Math.random() * 0.24,
      phase: Math.random() * Math.PI * 2,
      isHeart: idx < 6
    }));
    const burstHearts = [];

    function drawMiniHeart(x, y, size) {
      ctx.beginPath();
      ctx.moveTo(x, y + size * 0.35);
      ctx.bezierCurveTo(x - size, y - size * 0.35, x - size * 0.55, y - size * 1.05, x, y - size * 0.4);
      ctx.bezierCurveTo(x + size * 0.55, y - size * 1.05, x + size, y - size * 0.35, x, y + size * 0.35);
      ctx.fill();
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(time) {
      if (prefersReducedMotion || document.hidden) {
        ctx.clearRect(0, 0, width, height);
        rafId = null;
        return;
      }

      ctx.clearRect(0, 0, width, height);
      const isLightSlide = currentIndex === 2 || currentIndex === 6;
      ctx.fillStyle = isLightSlide ? "#B90B32" : "#F7EBDC";
      const opacityFactor = isLightSlide ? 0.48 : 0.86;
      const speedMult = isMusicPlaying ? 1.45 : 1;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx * speedMult;
        p.y += p.vy * speedMult;
        if (p.y < -0.03) p.y = 1.03;
        if (p.x < -0.03) p.x = 1.03;
        if (p.x > 1.03) p.x = -0.03;

        const twinkle = 0.72 + 0.28 * Math.sin(time * 0.0014 + p.phase);
        ctx.globalAlpha = p.alpha * twinkle * opacityFactor;
        if (p.isHeart && isMusicPlaying) {
          drawMiniHeart(p.x * width, p.y * height, p.r * 2.1);
        } else {
          ctx.beginPath();
          ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = burstHearts.length - 1; i >= 0; i--) {
        const b = burstHearts[i];
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.035;
        b.life -= 0.018;
        if (b.life <= 0) {
          burstHearts.splice(i, 1);
          continue;
        }
        ctx.fillStyle = "#B90B32";
        ctx.globalAlpha = Math.max(0, b.life * 0.85);
        drawMiniHeart(b.x, b.y, b.size);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(draw);
    }

    function start() {
      if (prefersReducedMotion || document.hidden || rafId !== null) return;
      rafId = requestAnimationFrame(draw);
    }

    spawnHeartBurst = (clientX, clientY) => {
      if (prefersReducedMotion) return;
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = 1.3 + Math.random() * 2.2;
        burstHearts.push({
          x: clientX,
          y: clientY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          size: 4 + Math.random() * 4,
          life: 1
        });
      }
      start();
    };

    restartCanvasLoop = start;
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearAmbientTweens();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        updateAmbientTweensForSlide(currentIndex);
        start();
      }
    });
    start();
  }

  function setupInteractions() {
    const openChatBtn = document.getElementById("open-chat-zoom");
    if (openChatBtn) {
      openChatBtn.addEventListener("click", () => {
        openLightbox("assets/chat-inicio.jpg", "Print da primeira conversa entre Pedro e Clara");
      });
    }

    document.querySelectorAll("[data-zoom-src]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLightbox(btn.getAttribute("data-zoom-src"), btn.getAttribute("data-zoom-alt") || "");
      });
    });

    const waxSealBtn = document.getElementById("wax-seal-btn");
    if (waxSealBtn) {
      waxSealBtn.addEventListener("click", () => {
        const rect = waxSealBtn.getBoundingClientRect();
        if (typeof spawnHeartBurst === "function") {
          spawnHeartBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
        }
        if (!prefersReducedMotion && typeof window.gsap !== "undefined") {
          window.gsap.fromTo(
            waxSealBtn,
            { scale: 1.24 },
            { scale: 1, duration: 0.45, ease: "elastic.out(1, 0.45)" }
          );
        }
      });
    }

    const lightbox = document.getElementById("lightbox");
    const closeBtn = document.getElementById("lightbox-close");
    if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
    if (lightbox) {
      lightbox.addEventListener("click", (event) => {
        if (event.target === lightbox) closeLightbox();
      });
    }
  }

  function openLightbox(src, alt) {
    const lightbox = document.getElementById("lightbox");
    const img = document.getElementById("lightbox-img");
    const closeBtn = document.getElementById("lightbox-close");
    if (!lightbox || !img || !src) return;

    lastFocusedElement = document.activeElement;
    img.src = src;
    img.alt = alt;
    lightbox.hidden = false;
    if (closeBtn) closeBtn.focus();

    if (!prefersReducedMotion && typeof window.gsap !== "undefined") {
      window.gsap.fromTo(
        img,
        { scale: 0.92, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.28, ease: "back.out(1.4)" }
      );
    }
  }

  function closeLightbox() {
    const lightbox = document.getElementById("lightbox");
    const img = document.getElementById("lightbox-img");
    if (!lightbox) return;
    lightbox.hidden = true;
    if (img) img.removeAttribute("src");
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
      lastFocusedElement = null;
    }
  }

  initIcons();
  buildProgressBars();
  buildConcentricHearts();
  buildRadarRings();
  audioApi = initAudioPlayer();
  bindNavigation();
  setupInteractions();
  initAmbientCanvas();
  updateElapsedCounter();
  setInterval(updateElapsedCounter, 1000);
  goToSlide(0, { animateEntrance: false });
})();
