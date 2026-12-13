# Cloudlet Mobile UI/UX Specification

Status: proposed interface specification; no frontend files changed.

## 1. Product surface

Cloudlet is one companion surface inside QQCross. It must not look like a separate AI app or expose legacy provider branding. The entry point should be discoverable from the QQCross navigation without interrupting the core scanword/game flow.

## 2. Visual direction

- Calm dark interface aligned with QQCross.
- Primary palette: deep burgundy, muted purple, charcoal, and restrained warm accents.
- Avoid neon, harsh pure-white backgrounds, and bright pink as the dominant color.
- Maintain readable contrast and clear focus states.
- Use subtle transitions; respect reduced-motion preferences.
- No decorative animation that delays sending or reading a response.

## 3. Mobile-first layout

1. Header: Cloudlet identity, connection state, and conversation actions.
2. Message timeline: readable user/assistant distinction, source references, and attachment previews.
3. Composer: multiline input, send action, image attachment, and clear disabled/loading states.
4. Optional capability status: search/vision activity shown only when relevant.
5. Conversation history: accessible through a compact drawer or history screen.
6. Memory controls: separate settings surface; never mix memory management with message deletion.

## 4. Required states

- Initial / no conversation.
- Loading / waiting for response.
- Streaming or staged response (if supported by the API).
- Search in progress.
- Image attached / image processing.
- Offline / reconnecting.
- Authentication expired.
- Rate limited / quota exhausted.
- Partial module failure.
- Message send failed with retry.
- History unavailable / not saved.
- Empty history and deleted conversation.

Each state must communicate what happened and whether the user's message was saved or sent.

## 5. Accessibility and interaction

- Touch targets should be comfortably sized.
- Composer and send action must work with mobile keyboards.
- Maintain scroll position when opening source links or returning to chat.
- Provide accessible labels for icon-only actions.
- Do not rely on color alone for status.
- Respect system text scaling and reduced motion.
- Ensure source links are visibly distinct and keyboard/touch accessible.

## 6. History and memory separation

- History screen lists conversations and supports rename/archive/delete where implemented.
- Memory screen separately lists durable memories and supports review/edit/delete.
- Deleting a conversation must not imply deletion of memory.
- Memory is never hidden in a generic chat-history menu.
- No automatic memory save without the approved consent/review flow.

## 7. Source presentation

- Show title, host, publication date if known, and a concise source status.
- Distinguish search result from independently verified source.
- Do not display a verification badge unless the verification module produced evidence.
- External links open safely and do not execute page content inside the app.

## 8. Acceptance criteria

- Works on narrow Android and iPhone viewports.
- No horizontal overflow in message bubbles, source cards, or composer.
- Loading/error states remain usable on slow networks.
- Text remains legible at increased font scale.
- Composer never becomes hidden behind the on-screen keyboard.
- History and memory remain distinct in labels, navigation, and deletion behavior.
- Existing QQCross game navigation remains usable.
