# Twilio set-up

Environment variables (Vercel and .env.local). Never commit the auth token.

| Name | Value |
|---|---|
| TWILIO_ACCOUNT_SID | Starts with AC. Twilio Console home page. |
| TWILIO_AUTH_TOKEN | Twilio Console home page (secret). |
| TWILIO_SMS_FROM | Your approved alphanumeric sender ID (up to 11 characters), or a Twilio phone number in +E.164 form. |
| TWILIO_MESSAGING_SERVICE_SID | Optional, starts with MG. If set it is used instead of TWILIO_SMS_FROM. |
| TWILIO_STATUS_CALLBACK_URL | https://results.eduxellence.org/api/webhooks/twilio (exact, no trailing slash, no query). |
| TWILIO_ENABLE_NIGERIA | Leave unset. Set to true only if Twilio should also send to +234 numbers. |

Console steps: enable SMS geographic permissions for each destination country, check the sender ID registration status per country, and (while on a trial account) verify the phone numbers you test with.
