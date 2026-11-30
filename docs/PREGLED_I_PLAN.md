# Metis Fit: pregled projekta i plan razvoja (2026-11-29)

## 1. Stanje danas

| Deo                                | Stanje                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Aplikacija za člana (fit.metis.rs) | 63 ekrana, 9 jezika (svi tekstovi prevedeni), radi bez interneta (otvaranje, sačuvani podaci, rezervni QR, beleženje treninga) |
| Admin (admin.fit.metis.rs)         | 42 stranice, 8 jezika (arapski isključen), obraćanje sa "vi", recepcija radi i kad server ili internet padnu                   |
| API (api.fit.metis.rs)             | 355 ruta, 859 automatskih testova (svi prolaze), RLS izolacija po teretani                                                     |
| Baza (Supabase, EU)                | 72 migracije, 42 MB (od toga 21 MB slike), 121 vežba u biblioteci (117 sa slikama, sve na 9 jezika)                            |
| Kvalitet koda                      | lint i provera tipova prolaze u celom repozitorijumu, u kodu i istoriji nema lozinki ni tokena                                 |

## 2. Ispravljeno tokom pregleda

- **Lint je pucao, a sa njim i CI.** Uzrok su bili service worker i build skripte (`self`, `require` bez deklaracije). Ispravljeno u zajedničkoj ESLint konfiguraciji.
- **Nazivi vežbi u planovima treninga.** Dolazili su na jeziku teretane umesto na jeziku aplikacije, pa je Nemac video engleske ili srpske nazive. Sada stižu na jeziku aplikacije, a naslov plana ostaje na jeziku teretane.
- **Lista vežbi pri promeni jezika** je kratko pokazivala stare nazive. Ispravljeno.
- **Indeks za proveru QR kodova** (migracija 072).
- **Biblioteka vežbi:** 35 novih vežbi sa slikama, svaka sa nazivom i uputstvom na 9 jezika (migracija 071).

## 3. Šta treba uraditi

### 3a. Hitno, pre prvih pravih teretana (traži vašu odluku ili pristup)

1. ~~**Backup baze.**~~ Pripremljeno (docs/BACKUP.md): ostaje da dodate dve tajne vrednosti u GitHub. Na besplatnom Supabase planu nema automatskog backup-a. Ako se baza ošteti ili nešto obriše, podaci se ne mogu vratiti. Dve opcije:
   - Supabase Pro (oko 25 USD mesečno): dnevni backup, 7 dana unazad.
   - Besplatno: noćni šifrovani izvoz baze preko GitHub Actions. Za to treba da u GitHub dodate dve tajne vrednosti: adresu baze i lozinku za šifrovanje. Ja pripremam workflow i proveru vraćanja.
2. **Promena lozinki.** Lozinka baze, GitHub token i vaša lozinka za prijavu pojavili su se u razgovoru. Treba ih promeniti:
   - Supabase: Database, pa Reset password, pa nova adresa u Render env za API.
   - GitHub: obrisati stari token i napraviti novi.
   - Vaš nalog: nova lozinka.
3. ~~**Email (Resend DNS + Supabase SMTP).**~~ Urađeno 2026-11-30 (fit@metis.rs, šabloni na 9 jezika). Bez ovoga Supabase šalje svega nekoliko mejlova na sat. Potvrda registracije i reset lozinke će zapinjati čim dođe više korisnika.
4. **Dvofaktorska prijava za vlasnike i menadžere.** Trenutno je isključena (`REQUIRE_MFA_FOR_ADMIN=false`, na vaš zahtev). Pre prvih klijenata treba je uključiti, jer admin ima lične podatke članova i novac.
5. **Praćenje dostupnosti.** Besplatan monitor (npr. UptimeRobot) koji svake minute proverava `api.fit.metis.rs/health` i šalje mejl ili SMS ako padne.

### 3b. Važno, tehnički deo (mogu da uradim bez vaše odluke)

1. ~~**Admin se učitava sporije nego što treba.**~~ Urađeno 2026-12-01 (262 kB umesto 820 kB + 1,3 MB jezika). Sve stranice i svi jezici idu odjednom (najveći fajl ima 820 KB). Treba ih učitavati po potrebi, kao u aplikaciji.
2. **Ranjivosti u zavisnostima:**
   - Astro u `apps/web`: kritična. Sajt nije objavljen, pa produkcija nije ugrožena. Treba ga ili nadograditi na Astro 7 (traži Node 22.23 ili noviji na računaru), ili obrisati `apps/web` ako se sajt ne radi.
   - i18next: srednja, traži veliku nadogradnju.
3. **Testovi ekrana (e2e).** API ima 859 testova, aplikacija 19, admin nijedan test ekrana. Treba napraviti Playwright testove za glavne tokove u CI-ju:
   - prijava;
   - QR i ulaz;
   - rezervacija časa;
   - uplata na recepciji;
   - kafić.
4. **Slike su u bazi (21 MB).** To je u redu do oko 200 MB. Posle toga slike (posebno fotografije napretka) treba prebaciti u Supabase Storage ili Cloudflare R2, jer baza poskupljuje i usporava backup.
5. **API radi na jednoj instanci.** Ograničenje broja zahteva i pozadinski poslovi (podsetnici, izazovi) su u memoriji. Za dve ili više instanci treba zaključavanje poslova u bazi. Sada nije problem.
6. ~~**Dokumentacija.**~~ PROGRESS.md je dnevnik, aktuelno stanje je ovde. `docs/PROGRESS.md` je zastareo (opisuje početak projekta). Ovaj dokument ga zamenjuje kao pregled stanja.

### 3c. Manje stvari

- Recepcija bez veze radi dok je stranica otvorena. Ponovna prijava traži server, jer je admin sesija vezana za karticu. Upisano je u SECURITY.md §5b.
- 4 vežbe nemaju sliku: burpee, runde na vreći, boks u senci, wall ball. Fotografija za Palof potisak je drugačijeg stila od ostalih.
- Arapski u adminu: preveden je samo deo tekstova, pa je jezik isključen dok se ne završi.
- Veliki fajlovi koje vredi podeliti kad se budu menjali: `MapEditorPage` (1092 linije), `ShiftsPage` (918), `nutrition.tsx` (859), `DocumentEditor` (844).

## 4. Plan i cilj razvoja

**Cilj:** Metis Fit kao platforma za teretane u regionu. Jedna aplikacija za člana, trenera i vlasnika, koja je bolja od GoFitness-a:

- lepša i brža;
- na 9 jezika;
- radi i bez interneta;
- svaka teretana ima svoj izgled, a platforma ostaje Metis Fit.

Zarada dolazi od mesečne pretplate teretana na platformu.

**Faze (predlog redosleda):**

1. **Spremno za prve teretane (1-2 nedelje).**
   - Sve iz 3a: backup, lozinke, email, MFA, monitoring.
   - e2e testovi glavnih tokova.
   - Uvoz postojećih članova iz Excel/CSV fajla, da teretana pređe za jedan dan.
   - Kratko uputstvo za vlasnika i recepciju.
2. **Naplata.**
   - Online plaćanje članarina karticom (provajder u Srbiji, npr. AllSecure, Monri ili banka).
   - Automatska obnova.
   - Naplata pretplate teretanama za platformu (fakture po teretani).
3. **Aplikacija u prodavnicama (App Store, Google Play, preko Expo EAS).**
   - Pouzdanije notifikacije.
   - Potpun rad bez interneta.
   - QR u Apple/Google Wallet-u, da član ne mora ni da otvara aplikaciju.
4. **Zadržavanje članova.**
   - Vlasnik vidi ko prestaje da dolazi.
   - Automatske poruke (npr. "nismo te videli 14 dana").
   - Statistika po paketima i terminima.
5. **Servio integracija.** API, webhooks i outbox za kasu (plan u ARHITEKTURA_PREDLOG.md).
6. **AI samo kao dodatak**, uključen na zahtev, nikad podrazumevano. Primeri: prepoznavanje obroka sa fotografije, predlog treninga.
