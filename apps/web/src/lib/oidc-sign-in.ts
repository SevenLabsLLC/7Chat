export function oidcSignInMessage(code: string | null): string | null {
  if (!code) return null;
  switch (code) {
    case "not_linked":
      return "This Seven Labs account is not linked to a 7Chat account. Register with the same email, then try again.";
    case "unverified":
      return "Verify that email at Seven Labs ID, then try again.";
    case "linked_elsewhere":
      return "That 7Chat account is already linked to a different Seven Labs account.";
    case "bot":
      return "Bot accounts cannot sign in with Seven Labs ID.";
    case "denied":
      return "Seven Labs ID sign-in was cancelled.";
    case "unavailable":
      return "Seven Labs ID did not respond. You can still use the password form.";
    case "issuer_mismatch":
      return "That sign-in did not match the configured Seven Labs ID issuer.";
    default:
      return "Seven Labs ID sign-in could not be completed. Try again.";
  }
}
