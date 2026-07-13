/* ============================================================
   chatbot.js — LifeLine Assistant
   ------------------------------------------------------------
   Vanilla JS, no frameworks, no external chatbot APIs.
   Relies on globals already provided by js/api.js:
     Api.getInventory()  -> GET /inventory
     Auth.isLoggedIn()   -> boolean
   Self-contained: builds its own DOM, doesn't touch
   #loginForm / #registerForm / #formMsg in any way.
   ============================================================ */

(function () {
  "use strict";

  const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

  // Conversation state machine
  const STATE = {
    MENU: "MENU",
    AWAIT_BLOOD_GROUP: "AWAIT_BLOOD_GROUP",
    AWAIT_UNITS: "AWAIT_UNITS",
    AWAIT_REQUEST_CONFIRM: "AWAIT_REQUEST_CONFIRM"
  };

  let state = STATE.MENU;
  let pendingBloodGroup = null;

  /* ---------- DOM scaffold ---------- */
  function buildWidget() {
    const root = document.createElement("div");
    root.id = "ll-chatbot";
    root.innerHTML = `
      <div class="ll-window" role="dialog" aria-label="LifeLine Assistant chat">
        <div class="ll-header">
          <svg class="ll-drop" viewBox="0 0 24 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 1C12 1 3 12.5 3 18.5C3 23.7467 7.02944 26.9 12 26.9C16.9706 26.9 21 23.7467 21 18.5C21 12.5 12 1 12 1Z" fill="#fff" stroke="#C9A227" stroke-width="0.5"/>
          </svg>
          <div class="ll-header-text">
            <span class="ll-header-title">LifeLine Assistant</span>
            <span class="ll-header-sub">Online</span>
          </div>
        </div>
        <div class="ll-body" id="llBody"></div>
        <div class="ll-input-row">
          <input type="text" id="llInput" placeholder="Type a message…" autocomplete="off">
          <button type="button" id="llSendBtn" aria-label="Send">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M3 20L21 12L3 4V10L15 12L3 14V20Z" fill="currentColor"/>
            </svg>
          </button>
        </div>
      </div>
      <button type="button" class="ll-fab" id="llFab" aria-label="Open LifeLine Assistant">
        <svg class="ll-fab-chat-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 1C12 1 3 12.5 3 18.5C3 23.7467 7.02944 26.9 12 26.9C16.9706 26.9 21 23.7467 21 18.5C21 12.5 12 1 12 1Z" fill="currentColor" transform="scale(0.85) translate(1,-1)"/>
        </svg>
        <svg class="ll-fab-close-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
        </svg>
      </button>
    `;
    document.body.appendChild(root);
    return root;
  }

  /* ---------- message rendering ---------- */
  function scrollToBottom(body) {
    body.scrollTop = body.scrollHeight;
  }

  function addMessage(text, sender = "bot") {
    const body = document.getElementById("llBody");
    const msg = document.createElement("div");
    msg.className = `ll-msg ${sender}`;
    msg.textContent = text;
    body.appendChild(msg);
    scrollToBottom(body);
  }

  function addError(text) {
    const body = document.getElementById("llBody");
    const msg = document.createElement("div");
    msg.className = "ll-msg error";
    msg.textContent = text;
    body.appendChild(msg);
    scrollToBottom(body);
  }

  function showTyping() {
    const body = document.getElementById("llBody");
    const typing = document.createElement("div");
    typing.className = "ll-typing";
    typing.id = "llTyping";
    typing.innerHTML = "<span></span><span></span><span></span>";
    body.appendChild(typing);
    scrollToBottom(body);
  }

  function hideTyping() {
    const typing = document.getElementById("llTyping");
    if (typing) typing.remove();
  }

  function addQuickReplies(options) {
    // options: [{ label, onClick }]
    const body = document.getElementById("llBody");
    const wrap = document.createElement("div");
    wrap.className = "ll-quick-replies";
    options.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ll-quick-btn";
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        // lock this button group after use
        Array.from(wrap.children).forEach((b) => (b.disabled = true));
        addMessage(opt.label, "user");
        opt.onClick();
      });
      wrap.appendChild(btn);
    });
    body.appendChild(wrap);
    scrollToBottom(body);
  }

  async function botSay(text, delay = 350) {
    showTyping();
    await new Promise((res) => setTimeout(res, delay));
    hideTyping();
    addMessage(text, "bot");
  }

  /* ---------- redirect helpers ---------- */
  function isLoggedIn() {
    try {
      return typeof Auth !== "undefined" && !!Auth.isLoggedIn && Auth.isLoggedIn();
    } catch (err) {
      console.warn("[chatbot] Auth.isLoggedIn() check failed:", err);
      return false;
    }
  }

  function goToRegister() {
    window.location.href = "register.html";
  }

  function goToLogin() {
    window.location.href = "index.html";
  }

  /* ---------- main menu ---------- */
  function showMainMenu() {
    state = STATE.MENU;
    pendingBloodGroup = null;
    addQuickReplies([
      { label: "Check Blood Availability", onClick: startAvailabilityFlow },
      { label: "Register as Donor", onClick: handleRegisterAsDonor },
      { label: "Login Help", onClick: handleLoginHelp },
      { label: "Emergency Blood Request", onClick: handleEmergencyRequest }
    ]);
  }

  /* ---------- Blood Availability flow ---------- */
  function startAvailabilityFlow() {
    state = STATE.AWAIT_BLOOD_GROUP;
    botSay("Sure — which blood group would you like to check?").then(() => {
      const body = document.getElementById("llBody");
      const wrap = document.createElement("div");
      wrap.className = "ll-quick-replies";
      BLOOD_TYPES.forEach((type) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ll-quick-btn";
        btn.textContent = type;
        btn.addEventListener("click", () => {
          Array.from(wrap.children).forEach((b) => (b.disabled = true));
          addMessage(type, "user");
          pendingBloodGroup = type;
          askUnits();
        });
        wrap.appendChild(btn);
      });
      body.appendChild(wrap);
      scrollToBottom(body);
    });
  }

  function askUnits() {
    state = STATE.AWAIT_UNITS;
    botSay(`How many units of ${pendingBloodGroup} do you need? (Type a number)`);
    // user answers via the free-text input; handled in handleUserInput()
  }

  async function checkAvailability(bloodGroup, unitsNeeded) {
    showTyping();
    try {
      const inventory = await Api.getInventory();
      hideTyping();

      const list = Array.isArray(inventory) ? inventory : [];
      const match = list.find(
        (item) => (item.bloodType || item.bloodGroup || "").toUpperCase() === bloodGroup.toUpperCase()
      );

      const availableUnits = match ? Number(match.units) || 0 : 0;

      if (match && availableUnits >= unitsNeeded) {
        addMessage(`✅ ${bloodGroup} is available. Available units: ${availableUnits}`, "bot");
        state = STATE.AWAIT_REQUEST_CONFIRM;
        await botSay("Would you like to create a blood request?", 250);
        addQuickReplies([
          { label: "Yes, create request", onClick: handleCreateRequestYes },
          { label: "No, thanks", onClick: () => { botSay("No problem — is there anything else I can help with?"); showMainMenu(); } }
        ]);
      } else {
        addMessage(
          `❌ Currently unavailable. Please register/login to continue.`,
          "bot"
        );
        state = STATE.AWAIT_REQUEST_CONFIRM;
        await botSay("Would you like to register or sign in so we can notify you when it's available?", 250);
        addQuickReplies([
          { label: "Register", onClick: goToRegister },
          { label: "Login", onClick: goToLogin },
          { label: "Back to menu", onClick: showMainMenu }
        ]);
      }
    } catch (err) {
      hideTyping();
      console.error("[chatbot] getInventory failed:", err);
      addError("Sorry, I couldn't reach the inventory service right now. Please try again in a moment.");
      showMainMenu();
    }
  }

  function handleCreateRequestYes() {
    if (isLoggedIn()) {
      botSay("Great — taking you to the request form now.").then(() => {
        window.location.href = "requests.html";
      });
    } else {
      botSay("You'll need an account first.").then(() => {
        addQuickReplies([
          { label: "Register", onClick: goToRegister },
          { label: "Login", onClick: goToLogin }
        ]);
      });
    }
  }

  /* ---------- Register as Donor ---------- */
  function handleRegisterAsDonor() {
    if (isLoggedIn()) {
      botSay("You're already signed in. Taking you to your donor profile.").then(() => {
        window.location.href = "donors.html";
      });
    } else {
      botSay("Taking you to the registration page now.").then(goToRegister);
    }
  }

  /* ---------- Login Help ---------- */
  function handleLoginHelp() {
    botSay(
      "Use the email and password you registered with. If you signed up as a Donor/Patient or Staff/Doctor, switch the toggle at the top of the sign-in form to match your account type."
    ).then(() => {
      addQuickReplies([
        { label: "Go to Login", onClick: goToLogin },
        { label: "I need to register instead", onClick: goToRegister },
        { label: "Back to menu", onClick: showMainMenu }
      ]);
    });
  }

  /* ---------- Emergency Blood Request ---------- */
  function handleEmergencyRequest() {
    botSay(
      "For a life-threatening emergency, please call your nearest blood bank or hospital directly rather than waiting on this chat."
    ).then(() => {
      botSay("If you'd like, I can also help you submit an emergency request in the system.", 300).then(() => {
        addQuickReplies([
          { label: "Submit emergency request", onClick: handleCreateRequestYes },
          { label: "Back to menu", onClick: showMainMenu }
        ]);
      });
    });
  }

  /* ---------- free-text input handling ---------- */
  async function handleUserInput(text) {
    const trimmed = text.trim();
    if (!trimmed) return;

    addMessage(trimmed, "user");

    if (state === STATE.AWAIT_UNITS) {
      const units = parseInt(trimmed, 10);
      if (isNaN(units) || units < 1) {
        await botSay("Please enter a valid number of units (e.g. 2).");
        return;
      }
      await checkAvailability(pendingBloodGroup, units);
      return;
    }

    // Default: no free-form NLP, guide back to the menu
    await botSay("I can help best using the options below.");
    showMainMenu();
  }

  /* ---------- wiring ---------- */
  function init() {
    const root = buildWidget();
    const fab = document.getElementById("llFab");
    const input = document.getElementById("llInput");
    const sendBtn = document.getElementById("llSendBtn");

    fab.addEventListener("click", () => {
      root.classList.toggle("open");
      if (root.classList.contains("open")) {
        input.focus();
      }
    });

    sendBtn.addEventListener("click", () => {
      const val = input.value;
      input.value = "";
      handleUserInput(val);
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const val = input.value;
        input.value = "";
        handleUserInput(val);
      }
    });

    // Opening message
    botSay("Hi 👋 Welcome to LifeLine Blood Bank. How can I help you?", 200).then(() => {
      showMainMenu();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();