# E2E testovi (Playwright)

Glavni tokovi u pravom pregledaču: admin, aplikacija za članove i API zajedno.

| Test              | Šta proverava                                                             |
| ----------------- | ------------------------------------------------------------------------- |
| `entry.spec.ts`   | Prijava člana i recepcije, QR kartica u aplikaciji, recepcija pušta člana |
| `booking.spec.ts` | Član rezerviše grupni trening, teretana vidi rezervaciju                  |
| `payment.spec.ts` | Recepcija evidentira uplatu, potvrda uplate ide u red za mejl             |
| `cafe.spec.ts`    | Član naruči u kafiću preko aplikacije, šank naplati u adminu              |

Podaci koji testu trebaju prave se preko API-ja (imena počinju sa `E2E`), a sam tok se radi
klikovima kao čovek. Tekstovi se čitaju iz `sr.json`, pa promena teksta ne ruši test.

## Lokalno

Potrebni su upaljeni baza (`pnpm db:dev`), API sa `DEV_LOGIN=true` (4000), admin (5180) i
aplikacija (8081), oba sa DEV prijavom. Zatim:

    pnpm --filter @grit/e2e exec playwright install chromium   # prvi put
    pnpm --filter @grit/e2e e2e

Druge adrese: `E2E_API_URL`, `E2E_ADMIN_URL`, `E2E_APP_URL`.

## CI

Posao `e2e` u `.github/workflows/ci.yml` diže sve od nule (prazna baza sa probnim podacima) pri
svakom push-u na main. Kad padne, izveštaj i snimci ekrana su u artefaktu `e2e-report`.
