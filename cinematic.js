
// ==========================================
// VERSION 9 - CINEMATIC LILY GARDEN
// File: cinematic.js
// ==========================================

(function () {

    "use strict";

    const SETTINGS = {

        // Message appears after the bloom
        messageStart: 8500,

        // Time between each letter
        letterDelay: 65,

        // Delay between the two lines
        lineDelay: 350,

        // Controls fade after inactivity
        idleDelay: 4500,

        // Background particle count
        desktopParticles: 28,
        mobileParticles: 12,

        // Enable additional effects
        breathingGlow: true,
        floatingParticles: true,
        autoHideButtons: true
    };

    let messageElements = [];
    let controls = [];

    let messageElapsed = 0;
    let previousFrame = null;

    let messageRevealed = false;
    let isPaused = false;
    let idleTimer = null;

    let messageCompletionTime = Infinity;

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    // ======================================
    // FIND EXISTING CANVAS
    // ======================================

    function findCanvas() {

        return document.getElementById(
            "flowerCanvas"
        ) || document.querySelector("canvas");
    }

    // ======================================
    // FIND EXISTING CUSTOM MESSAGE
    // ======================================

    function normalizeText(text) {

        return text
            .toLowerCase()
            .replace(/[!?.,]/g, "")
            .replace(/\s+/g, " ")
            .trim();
    }

    function findMessages() {

        const candidates = Array.from(
            document.querySelectorAll(
                "h1, h2, h3, p, div, span"
            )
        );

        const expectedLines = [

            "Tune Banane Bola Tha",

            "Toh Q Nai Banata Mai!!"
        ];

        messageElements = expectedLines
            .map(line => {

                return candidates.find(el => {

                    return (
                        el.children.length === 0 &&
                        normalizeText(
                            el.textContent
                        ) === normalizeText(line)
                    );
                });
            })
            .filter(Boolean);

        messageElements.forEach(el => {

            el.dataset.v9OriginalText =
                el.textContent.trim();

            el.classList.add("v9-message");

            el.setAttribute(
                "aria-label",
                el.dataset.v9OriginalText
            );
        });

        if (messageElements.length !== 2) {

            console.warn(
                "V9: Could not find both custom message lines."
            );
        }
    }

    // ======================================
    // CINEMATIC OPENING
    // ======================================

    function createIntro() {

        if (reducedMotion) return;

        const oldIntro =
            document.getElementById("v9-intro");

        if (oldIntro) oldIntro.remove();

        const intro =
            document.createElement("div");

        intro.id = "v9-intro";

        intro.setAttribute(
            "aria-hidden", "true"
        );

        document.body.appendChild(intro);

        intro.addEventListener(
            "animationend",
            () => intro.remove(),
            { once: true }
        );
    }

    // ======================================
    // AMBIENT PINK LIGHT
    // ======================================

    function createAmbientLight() {

        if (
            document.getElementById("v9-ambient")
        ) return;

        const ambient =
            document.createElement("div");

        ambient.id = "v9-ambient";

        ambient.setAttribute(
            "aria-hidden", "true"
        );

        document.body.appendChild(ambient);
    }

    // ======================================
    // FLOATING BACKGROUND PARTICLES
    // ======================================

    function createParticles() {

        if (
            !SETTINGS.floatingParticles ||
            reducedMotion
        ) return;

        const oldParticles =
            document.getElementById(
                "v9-particles"
            );

        if (oldParticles) {

            oldParticles.remove();
        }

        const container =
            document.createElement("div");

        container.id = "v9-particles";

        container.setAttribute(
            "aria-hidden", "true"
        );

        const count =
            window.innerWidth <= 600
                ? SETTINGS.mobileParticles
                : SETTINGS.desktopParticles;

        for (let i = 0; i < count; i++) {

            const particle =
                document.createElement("span");

            particle.className = "v9-particle";

            const size =
                0.8 + Math.random() * 2;

            const duration =
                12 + Math.random() * 18;

            particle.style.left =
                Math.random() * 100 + "%";

            particle.style.width =
                size + "px";

            particle.style.height =
                size + "px";

            particle.style.animationDuration =
                duration + "s";

            particle.style.animationDelay =
                -(Math.random() * duration) + "s";

            particle.style.setProperty(
                "--particle-drift",
                (Math.random() * 100 - 50) + "px"
            );

            particle.style.setProperty(
                "--particle-opacity",
                0.12 + Math.random() * 0.3
            );

            container.appendChild(particle);
        }

        document.body.appendChild(container);
    }

    // ======================================
    // HIDE MESSAGE BEFORE BLOOM
    // ======================================

    function resetMessage() {

        messageElapsed = 0;
        messageRevealed = false;
        messageCompletionTime = Infinity;

        messageElements.forEach(el => {

            el.textContent =
                el.dataset.v9OriginalText;

            el.classList.remove(
                "v9-message-complete"
            );

            el.classList.add(
                "v9-message-hidden"
            );
        });
    }

    // ======================================
    // LETTER BY LETTER MESSAGE REVEAL
    // ======================================

    function revealMessage() {

        if (messageRevealed) return;

        messageRevealed = true;

        let delay = 0;

        messageElements.forEach(el => {

            const original =
                el.dataset.v9OriginalText;

            el.textContent = "";

            el.classList.remove(
                "v9-message-hidden"
            );

            if (reducedMotion) {

                el.textContent = original;
                return;
            }

            const words = original.split(" ");

            words.forEach((word, wordIndex) => {

                const wordContainer =
                    document.createElement("span");

                wordContainer.style.whiteSpace =
                    "nowrap";

                wordContainer.setAttribute(
                    "aria-hidden", "true"
                );

                Array.from(word).forEach(char => {

                    const letter =
                        document.createElement(
                            "span"
                        );

                    letter.className = "v9-letter";

                    letter.textContent = char;

                    letter.style.animationDelay =
                        delay + "ms";

                    wordContainer.appendChild(
                        letter
                    );

                    delay += SETTINGS.letterDelay;
                });

                el.appendChild(wordContainer);

                if (wordIndex < words.length - 1) {

                    el.appendChild(
                        document.createTextNode(" ")
                    );
                }
            });

            delay += SETTINGS.lineDelay;
        });

        messageCompletionTime =
            messageElapsed + delay + 650;
    }

    // ======================================
    // PAUSE SYNCHRONIZATION
    // ======================================

    function updatePauseState() {

        const pauseButton = controls.find(btn => {

            return /^(pause|resume)$/i.test(
                btn.textContent.trim()
            );
        });

        if (!pauseButton) return;

        isPaused = /^resume$/i.test(
            pauseButton.textContent.trim()
        );

        document.body.classList.toggle(
            "v9-paused",
            isPaused
        );
    }

    // ======================================
    // CINEMATIC ANIMATION CLOCK
    // ======================================

    function cinematicClock(now) {

        if (previousFrame === null) {

            previousFrame = now;
        }

        const delta = Math.min(
            now - previousFrame,
            100
        );

        previousFrame = now;

        updatePauseState();

        if (!isPaused && !document.hidden) {

            messageElapsed += delta;
        }

        if (
            messageElapsed >=
            SETTINGS.messageStart
        ) {

            revealMessage();
        }

        if (
            messageElapsed >=
            messageCompletionTime
        ) {

            messageElements.forEach(el => {

                el.classList.add(
                    "v9-message-complete"
                );
            });

            messageCompletionTime = Infinity;
        }

        requestAnimationFrame(cinematicClock);
    }

    // ======================================
    // AUTO HIDE CONTROLS
    // ======================================

    function showControls() {

        document.body.classList.remove(
            "v9-idle"
        );

        clearTimeout(idleTimer);

        if (!SETTINGS.autoHideButtons) return;

        idleTimer = setTimeout(() => {

            if (!isPaused) {

                document.body.classList.add(
                    "v9-idle"
                );
            }

        }, SETTINGS.idleDelay);
    }

    // ======================================
    // BLOOM AGAIN SYNCHRONIZATION
    // ======================================

    function restartCinematic() {

        isPaused = false;

        document.body.classList.remove(
            "v9-paused"
        );

        resetMessage();

        previousFrame = null;

        showControls();
    }

    // ======================================
    // CONNECT EXISTING BUTTONS
    // ======================================

    function connectControls() {

        controls = Array.from(
            document.querySelectorAll("button")
        ).filter(btn => {

            return /bloom again|generate again|pause|resume|fullscreen|save image/i
                .test(btn.textContent);
        });

        controls.forEach(btn => {

            btn.classList.add("v9-control");

            const label =
                btn.textContent.trim();

            if (
                /bloom again|generate again/i
                    .test(label)
            ) {

                btn.addEventListener(
                    "click",
                    restartCinematic
                );
            }

            btn.addEventListener(
                "click",
                showControls
            );
        });

        if (controls.length > 0) {

            const parent =
                controls[0].parentElement;

            const sameParent =
                controls.every(btn => {

                    return btn.parentElement
                        === parent;
                });

            if (
                sameParent &&
                parent !== document.body &&
                parent.children.length
                    === controls.length
            ) {

                parent.classList.add(
                    "v9-controls-container"
                );
            }
        }

        window.addEventListener(
            "pointermove",
            showControls,
            { passive: true }
        );

        window.addEventListener(
            "pointerdown",
            showControls,
            { passive: true }
        );

        window.addEventListener(
            "keydown",
            showControls
        );

        document.addEventListener(
            "focusin",
            showControls
        );

        showControls();
    }

    // ======================================
    // MOBILE SCREEN RESIZE
    // ======================================

    let resizeTimer;

    window.addEventListener("resize", () => {

        clearTimeout(resizeTimer);

        resizeTimer = setTimeout(() => {

            createParticles();

        }, 250);
    });

    // ======================================
    // INITIALIZE VERSION 9
    // ======================================

    function initializeVersion9() {

        const canvas = findCanvas();

        if (
            canvas &&
            SETTINGS.breathingGlow
        ) {

            canvas.classList.add(
                "v9-cinematic-canvas"
            );
        }

        findMessages();

        resetMessage();

        createIntro();

        createAmbientLight();

        createParticles();

        connectControls();

        requestAnimationFrame(
            cinematicClock
        );

        console.log(
            "Version 9 - Cinematic Lily Garden loaded."
        );
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeVersion9,
            { once: true }
        );

    } else {

        initializeVersion9();
    }

})();

// ==========================================
// END OF VERSION 9 JAVASCRIPT
// ==========================================
