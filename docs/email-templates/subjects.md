# Subjects (paste into Supabase, one per email)

## confirm

```
{{ $l := or .Data.locale "sr" }}{{ if eq $l "en" }}Confirm your Metis Fit account{{ else if eq $l "ru" }}Подтвердите аккаунт Metis Fit{{ else if eq $l "de" }}Bestätige dein Metis Fit Konto{{ else if eq $l "es" }}Confirma tu cuenta de Metis Fit{{ else if eq $l "fr" }}Confirme ton compte Metis Fit{{ else if eq $l "it" }}Conferma il tuo account Metis Fit{{ else if eq $l "ar" }}أكّد حسابك في Metis Fit{{ else if eq $l "zh" }}确认您的 Metis Fit 账户{{ else }}Potvrdite nalog za Metis Fit{{ end }}
```

## reset

```
{{ $l := or .Data.locale "sr" }}{{ if eq $l "en" }}Reset your Metis Fit password{{ else if eq $l "ru" }}Сброс пароля Metis Fit{{ else if eq $l "de" }}Neues Passwort für Metis Fit{{ else if eq $l "es" }}Restablece tu contraseña de Metis Fit{{ else if eq $l "fr" }}Réinitialise ton mot de passe Metis Fit{{ else if eq $l "it" }}Reimposta la password di Metis Fit{{ else if eq $l "ar" }}إعادة تعيين كلمة مرور Metis Fit{{ else if eq $l "zh" }}重置您的 Metis Fit 密码{{ else }}Nova lozinka za Metis Fit{{ end }}
```

## email-change

```
{{ $l := or .Data.locale "sr" }}{{ if eq $l "en" }}Confirm your new email address{{ else if eq $l "ru" }}Подтвердите новый адрес почты{{ else if eq $l "de" }}Bestätige deine neue E-Mail-Adresse{{ else if eq $l "es" }}Confirma tu nuevo correo{{ else if eq $l "fr" }}Confirme ta nouvelle adresse e-mail{{ else if eq $l "it" }}Conferma il nuovo indirizzo email{{ else if eq $l "ar" }}أكّد بريدك الإلكتروني الجديد{{ else if eq $l "zh" }}确认您的新邮箱地址{{ else }}Potvrdite novu email adresu{{ end }}
```
