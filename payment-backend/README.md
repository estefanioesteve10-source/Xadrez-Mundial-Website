# Xadrez Mundial — Backend de Pagamentos (`PAYMENT_BACKEND_URL`)

Serviço Node.js 20+ (sem dependências externas) pronto para deploy no **Google Cloud Run** que implementa os endpoints consumidos pelo app Android (`PaymentProvider.kt`):

- `GET /health` — Estado de configuração do servidor.
- `POST /payments/google-play/verify` — Valida o token Firebase Auth (`Authorization: Bearer <idToken>`) e verifica o recibo (`INAPP` ou `SUBS`) na Google Play Developer API (`androidpublisher`), aprovando automaticamente a transação no Firestore.
- `POST /payments/stripe/checkout-session` — Valida o token Firebase Auth e cria uma sessão real de **Stripe Checkout** (Portugal `EUR`: MB WAY, Multibanco, Cartão; Brasil `BRL`: Pix, Cartão; Global: Cartão).
- `POST /payments/stripe/webhook` — Verifica a assinatura criptográfica `Stripe-Signature` (HMAC-SHA256) e aprova automaticamente o registro em `paymentTransactions` no Firestore quando `checkout.session.completed` é pago.

## Deploy rápido no Google Cloud Run (1 comando)

1. Autentique o `gcloud` no projeto Firebase (`gen-lang-client-0415994759`):

```bash
gcloud config set project gen-lang-client-0415994759
```

2. Faça o deploy a partir da pasta `payment-backend/`:

```bash
gcloud run deploy xadrez-mundial-payments \
  --source payment-backend \
  --region europe-west1 \
  --allow-unauthenticated \
  --set-env-vars "FIREBASE_PROJECT_ID=gen-lang-client-0415994759,FIRESTORE_DATABASE_ID=ai-studio-android-xadrezmu-6a2aa8fd-81cc-457d-84ca-85adc7efe1ac,ANDROID_PACKAGE_NAME=com.aistudio.xadrezmundial.qrzvkp,CHECKOUT_SUCCESS_URL=https://xadrezmundial.app/payment/success,CHECKOUT_CANCEL_URL=https://xadrezmundial.app/payment/cancel"
```

3. Configure os segredos sensíveis apenas no Cloud Run (usando Secret Manager ou variáveis de ambiente privadas do serviço):
   - `STRIPE_SECRET_KEY`
   - `STRIPE_WEBHOOK_SECRET` (registre `https://<SUA_URL_CLOUD_RUN>/payments/stripe/webhook` no painel da Stripe)
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (conta de serviço com acesso à Google Play Developer API e Firestore)

4. Copie a URL HTTPS gerada pelo Cloud Run (ex.: `https://xadrez-mundial-payments-xxxx-ew.a.run.app`) e cole em **`PAYMENT_BACKEND_URL`** no painel **Secrets** do AI Studio.

## Executar testes localmente

```bash
node --test payment-backend/server.test.mjs
```
