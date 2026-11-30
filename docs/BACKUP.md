# Backup baze (svake noći)

GitHub Actions (`.github/workflows/backup.yml`) svake noći u 03:30 (zimi) napravi kopiju
produkcijske baze. Kopija se šifruje lozinkom i odmah se proba vraćanje u praznu bazu. Ako vraćanje
ne uspe, posao je crven i GitHub šalje mejl. Šifrovane kopije stoje 30 dana u Actions → Database
backup → poslednje pokretanje → Artifacts.

## Jednom: dve tajne vrednosti

GitHub repozitorijum → Settings → Secrets and variables → Actions → New repository secret:

| Ime                 | Vrednost                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `PROD_DB_URL`       | Supabase → Connect → Session pooler (port 5432), sa lozinkom baze                                                                     |
| `BACKUP_PASSPHRASE` | Duga nasumična lozinka (npr. 6 nasumičnih reči). **Čuvajte je van GitHub-a** (menadžer lozinki), bez nje kopija ne može da se otvori. |

Zatim Actions → Database backup → Run workflow, da se odmah proveri da sve radi.

Kad promenite lozinku baze, ažurirajte i `PROD_DB_URL`.

## Vraćanje (ako zatreba)

1. Preuzmite `metis-GGGG-MM-DD.dump.enc` iz Artifacts.
2. Dešifrujte:
   `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in metis-GGGG-MM-DD.dump.enc -out metis.dump`
   (traži `BACKUP_PASSPHRASE`).
3. Vratite u bazu (novi Supabase projekat ili postojeći, posle dogovora):
   `pg_restore --no-owner --no-privileges -d "<adresa baze>" metis.dump`
4. Proverite aplikaciju i admin, pa ažurirajte `DATABASE_URL` na Render-u ako je baza nova.

Kopija sadrži naše podatke: šemu `public` (teretane, članovi, uplate, treninzi, slike u
`media_objects`), naloge (`auth`) i dnevnik migracija (`metis_meta`).
