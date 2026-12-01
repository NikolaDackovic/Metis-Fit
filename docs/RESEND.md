# Email preko Resend-a

Postoje dve vrste mejlova:

- **Nalog** (potvrda naloga, nova lozinka, promena email-a): šalje ih Supabase Auth preko SMTP-a (koraci 1 do 5).
- **Teretana članovima** (obaveštenja iz admina, članarina ističe za 7 i 3 dana, potvrda uplate): šalje ih API preko Resend API-ja (korak 7).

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

## 7. API: mejlovi teretane članovima

API šalje tri vrste mejlova u ime teretane (ime teretane je pošiljalac, adresa `fit@metis.rs`,
odgovor ide na mejl teretane iz podešavanja kluba):

| Mejl             | Kada                                                  | Isključuje se                 |
| ---------------- | ----------------------------------------------------- | ----------------------------- |
| Obaveštenje      | Admin → Obaveštenja, kvačica "Pošalji i mejlom"       | Ne šalje se bez kvačice       |
| Članarina ističe | 7 i 3 dana pre kraja, ako član nema sledeću članarinu | Admin → Obaveštenja → Mejlovi |
| Potvrda uplate   | Odmah posle svake uplate (recepcija, prodaja, online) | Admin → Obaveštenja → Mejlovi |

Mejl stiže i članovima bez aplikacije (npr. uvezenim iz Excel-a), na jeziku naloga člana (bez
naloga srpski). Svaki mejl osim potvrde uplate ima link za odjavu (i zaglavlje List-Unsubscribe
za Gmail). Svaki mejl se prvo upiše u tabelu `email_outbox`, pa se ništa ne šalje dvaput.
Neuspešan mejl se pokušava još dva puta (na 5 minuta); mejl stariji od dva dana se ne šalje.

Uključivanje na Render-u (servis metis-api, Environment):

| Promenljiva      | Vrednost                                          |
| ---------------- | ------------------------------------------------- |
| `EMAIL_PROVIDER` | `resend`                                          |
| `RESEND_API_KEY` | novi ključ iz Resend-a (Sending access, metis.rs) |
| `EMAIL_FROM`     | `fit@metis.rs`                                    |
| `APP_PUBLIC_URL` | `https://fit.metis.rs`                            |
| `API_PUBLIC_URL` | `https://api.fit.metis.rs`                        |

Za API napravite poseban ključ (npr. `metis-api`), ne onaj od Supabase-a, da se može ugasiti
posebno. Dok ključ nije upisan, admin prikazuje upozorenje i mejlovi čekaju u redu.
