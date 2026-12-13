import React, { useCallback, useRef, useState } from "react";

// Cloudflare Turnstile. Off until VITE_TURNSTILE_SITE_KEY is set; Supabase checks the answer on its side.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading = null;
function loadTurnstile() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => {
      loading = null; // allow another try
      reject(new Error("blocked"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

// field: show it in the form. missing: not answered yet. options: add to the Supabase call.
// reset: call after every attempt, because an answer can only be used once.
export function useCaptcha() {
  const [token, setToken] = useState(null);
  const [failed, setFailed] = useState(false);
  const widget = useRef(null);

  const attach = useCallback((el) => {
    if (!el) {
      if (widget.current !== null) window.turnstile?.remove(widget.current);
      widget.current = null;
      return;
    }
    loadTurnstile()
      .then((turnstile) => {
        if (!el.isConnected || widget.current !== null) return;
        widget.current = turnstile.render(el, {
          sitekey: SITE_KEY,
          theme: "light",
          callback: (answer) => {
            setFailed(false);
            setToken(answer);
          },
          "expired-callback": () => setToken(null),
          "error-callback": () => {
            setToken(null);
            setFailed(true);
          },
        });
      })
      .catch(() => setFailed(true));
  }, []);

  return {
    field: SITE_KEY ? (
      <div>
        <div ref={attach} />
        {failed && (
          <p role="alert" className="text-sm text-[#B3462F]">
            The security check couldn't load. Turn off any ad blocker for this page, then refresh.
          </p>
        )}
      </div>
    ) : null,
    missing: Boolean(SITE_KEY) && !token,
    options: token ? { captchaToken: token } : {},
    reset: () => {
      setToken(null);
      if (widget.current !== null) window.turnstile?.reset(widget.current);
    },
  };
}

export const CAPTCHA_MISSING = "Complete the security check first.";
