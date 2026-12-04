# MyPhone Messaging

Local React client for browsing Quo conversations and sending replies.

## Run locally

1. Install Node.js 18 or newer.
2. Open the app and enter the key on the Quo setup screen. The local server saves
   it in `.env.local` with owner-only permissions. You can also create the file
   yourself:

   ```dotenv
   QUO_API_KEY=your_quo_api_key
   ```

3. Install dependencies and start the local development server:

   ```sh
   npm install
   npm run dev
   ```

Open `http://127.0.0.1:3000`. The setup form sends the key only to the local
server; it is not stored in browser storage. The Vite development server reads
the local key and adds it to requests to Quo. Keep `.env.local` private and do
not commit it. Use **Sign out** in the inbox to remove the saved key and return
to the setup screen.

The local Vite proxy is for development on this machine, not a production
backend. A deployed app needs a server-side API bridge with equivalent secret
management and access controls.

## Messaging behavior

- Conversations and phone numbers are loaded from the connected Quo workspace.
- Use **New message** to start a text conversation by entering the recipient in
  international phone-number format (for example, `+14155550134`).
- The inbox shows a preview from one bounded latest-messages request per selected
  phone number; it refreshes every 30 seconds alongside the thread.
- Message history is fetched in cursor pages and filtered to the selected
  conversation. The virtualized thread keeps rendered DOM small for large
  histories.
- Every message shows its date and time.
- The newest 50 messages refresh every 30 seconds while the browser tab is visible;
  older loaded pages are not re-fetched for this refresh.
- Quo webhooks are the documented push mechanism. This local client does not
  run a public webhook receiver.
- Conversation names come from Quo conversation metadata. The current contacts
  list response does not include participant phone-number associations, so
  unnamed threads fall back to their phone numbers instead of downloading the
  full contacts directory.
- Media attachments, calling, and conversation inbox actions are not wired up
  yet; the composer only exposes text sending.
