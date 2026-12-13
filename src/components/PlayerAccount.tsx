import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { CloudUpload, LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { addMinedCoins, getAccount } from "@/game/balance.functions";
import { returnPendingNeno, setNeno, takePendingNeno } from "@/game/neno-balance";
import { setAccount } from "@/game/account";
import { Button } from "@/components/ui/button";

// Google's own brand mark and colours: the mark keeps its four colours, the button
// keeps one of Google's three themes instead of the app's brand colour.
const GOOGLE_MARK = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
  </svg>
);
const GOOGLE_THEME = { background: "#131314", border: "1px solid #8E918F", color: "#E3E3E3" } as const;

const SAVE_EVERY_MS = 5000;

/**
 * The sign-in affordance and the bridge between the shown balance and the player's
 * saved record. Signed out, mining still works and the balance stays on this device;
 * signed in, the saved balance is loaded and mined coins are written back every few
 * seconds through the database's own credit function.
 */
export function PlayerAccount() {
  const [signedIn, setSignedIn] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const loadAccount = useServerFn(getAccount);
  const credit = useServerFn(addMinedCoins);
  const queryClient = useQueryClient();

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => { if (alive) setSignedIn(!!data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(!!session));
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  // Signed in: start from the saved balance and show the saved name and picture.
  useEffect(() => {
    if (!signedIn) {
      setAccount({ signedIn: false, displayName: null, avatarUrl: null });
      return;
    }
    void loadAccount({})
      .then((a) => {
        setNeno(a.balanceMilli);
        setAccount({ signedIn: true, displayName: a.displayName, avatarUrl: a.avatarUrl });
      })
      .catch(() => toast.error("সেভ করা ব্যালেন্স পড়া যায়নি"));
  }, [signedIn, loadAccount]);

  // Signed in: write everything mined since the last save back to the player's record.
  useEffect(() => {
    if (!signedIn) return;
    const send = () => {
      const all = takePendingNeno();
      if (all <= 0) return;
      // The record accepts at most 1000 per write; the rest waits for the next one.
      const milli = Math.min(all, 1000);
      returnPendingNeno(all - milli);
      void credit({ data: { milli } }).catch(() => returnPendingNeno(milli));
    };
    const id = setInterval(send, SAVE_EVERY_MS);
    document.addEventListener("visibilitychange", send);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", send);
    };
  }, [signedIn, credit]);

  const signIn = async (provider: "google" | "lovable") => {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      if (result.redirected) return;
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setAccount({ signedIn: false, displayName: null, avatarUrl: null });
  };

  if (signedIn) {
    return (
      <div data-map-control className="account-control pointer-events-auto absolute z-50 flex items-center gap-1 rounded-md border border-border bg-background/95 px-2 py-1 shadow-sm">
        <CloudUpload className="size-4 text-primary" aria-hidden="true" />
        <span className="text-xs font-semibold text-foreground">সেভ হচ্ছে</span>
        <Button variant="ghost" size="icon" className="size-7" aria-label="সাইন আউট" title="সাইন আউট" onClick={() => void signOut()}>
          <LogOut className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div data-map-control className="account-control pointer-events-auto absolute z-50">
      <Button
        size="sm"
        variant="secondary"
        className="text-xs shadow-sm"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        প্রগ্রেছ সেভ করুন
      </Button>
      {open && (
        <>
          <button
            type="button"
            aria-label="বন্ধ করুন"
            className="fixed inset-0 z-[-1] cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="mt-2 flex w-52 flex-col gap-2 rounded-md border border-border bg-background/95 p-2 shadow-md">
            <p className="px-1 text-xs font-semibold text-foreground">সাইন ইন করুন</p>
            <Button
              className="w-full justify-center gap-[10px] px-3 py-2 text-sm font-medium"
              style={GOOGLE_THEME}
              disabled={busy}
              onClick={() => void signIn("google")}
            >
              {GOOGLE_MARK}
              Google দিয়ে চালিয়ে যান
            </Button>
            <Button
              className="w-full justify-center px-3 py-2 text-sm font-medium"
              disabled={busy}
              onClick={() => void signIn("lovable")}
            >
              Lovable দিয়ে চালিয়ে যান
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
