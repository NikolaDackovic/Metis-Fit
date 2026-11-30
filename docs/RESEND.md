# Email preko Resend-a (potvrda naloga, nova lozinka, promena email-a)

Sve mejlove za nalog šalje Supabase Auth. API ne šalje mejlove, pa je dovoljno da Supabase šalje
preko Resend-a (SMTP). Bez toga Supabase pušta samo nekoliko mejlova na sat i registracija zapinje.

Stanje 2026-11-30: DNS zapisi su upisani u Loopiju i vidljivi (DKIM, send, rsend). Zapisi sa
`.send` pripadaju domenu send.metis.rs drugog projekta i ostaju.

## 1. Loopia: DNS zapisi (5 minuta)

U Resend-u otvorite Domains → metis.rs. Tri zapisa iz te tabele upišite u Loopia DNS za `metis.rs`.
Vrednosti kopirajte iz Resend-a, jer je DKIM ključ jedinstven.

| Tip   | Ime (host)          | Vrednost (iz Resend-a)                     | Prioritet |
| ----- | ------------------- | ------------------------------------------ | --------- |
| TXT   | `resend._domainkey` | `p=MIGfMA0...` (dugačak ključ iz Resend-a) |           |
| CNAME | `send`              | `send.forge.rmta.net.`                     |           |
| CNAME | `rsend`             | `rsend-euw1.forge.rmta.net.`               |           |

Ne dirati: postojeći SPF i MX na `@` (Loopia pošta), `_dmarc`, kao i `@`, `api`, `www` i `app`.

Posle 10 do 30 minuta u Resend-u kliknite Verify. Status treba da bude Verified.

## 2. Resend: API ključ

API Keys → Create API key, ime `supabase-smtp`, dozvola Sending access, domen metis.rs.
Ključ se vidi samo jednom. Ne šaljite ga nikome, nego ga odmah upišite u korak 3.

## 3. Supabase: SMTP

Project Settings → Authentication → SMTP Settings → Enable Custom SMTP:

- Sender email: `fit@metis.rs` (pravo sanduče u Loopiji, pa odgovori članova stižu tamo)
- Sender name: `Metis Fit`
- Host: `smtp.resend.com`
- Port: `465`
- Username: `resend`
- Password: API ključ iz koraka 2

Zatim Authentication → Rate Limits: "Rate limit for sending emails" podići na npr. 100 na sat.

## 4. Supabase: adrese

Authentication → URL Configuration:

- Site URL: `https://fit.metis.rs`
- Redirect URLs: `https://fit.metis.rs/**`

## 5. Supabase: izgled mejlova (9 jezika)

Authentication → Emails → Templates. Za svaki mejl nalepite sadržaj iz `docs/email-templates/`:

| Supabase šablon | Fajl                | Naslov (Subject)             |
| --------------- | ------------------- | ---------------------------- |
| Confirm signup  | `confirm.html`      | `subjects.md` → confirm      |
| Reset password  | `reset.html`        | `subjects.md` → reset        |
| Change email    | `email-change.html` | `subjects.md` → email-change |

Sigurnosna obaveštenja (Security; uključiti ih):

| Supabase šablon       | Fajl                    | Naslov                           |
| --------------------- | ----------------------- | -------------------------------- |
| Password changed      | `password-changed.html` | `subjects.md` → password-changed |
| Email address changed | `email-changed.html`    | `subjects.md` → email-changed    |

Jezik mejla je jezik koji je osoba izabrala pri registraciji. Nalozi bez jezika, na primer oni koje
je napravila recepcija, dobijaju srpski.

Ako Supabase ne prihvati šablon u polju Subject, upišite običan naslov, npr. `Potvrdite nalog za Metis Fit`.

## 6. Provera

1. Na fit.metis.rs registrujte novi nalog sa pravom adresom.
2. Mejl treba da stigne za manje od minuta, sa adrese fit@metis.rs, na izabranom jeziku.
3. Posle potvrde nalog radi bez teretane: trening, ishrana, Moj dan i napredak. Teretana se bira
   kasnije u Profil → Teretana.
4. Proverite i "Zaboravljena lozinka?" na ekranu prijave.
