import type { ChannelSummary } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";

export function DevelopersPanel() {
  const queryClient = useQueryClient();
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api.bots() });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const selected = selectedId ?? bots.data?.bots[0]?.id ?? null;

  async function createBot(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const created = await api.createBot({ name, username, description: description || undefined });
      setName("");
      setUsername("");
      setDescription("");
      setSelectedId(created.id);
      await queryClient.invalidateQueries({ queryKey: ["bots"] });
    } catch (caught) {
      setError(errorText(caught, "The bot was not created."));
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold">Developers</h1>
        <p className="mt-1 text-sm text-muted">
          A bot is an account you own. It signs in with a token, not a password. Slash commands wait here for the bot to read them. 7Chat does not call a URL you host.
        </p>
      </div>
      <form onSubmit={(event) => void createBot(event)} className="space-y-3">
        <h2 className="text-lg font-semibold">New bot</h2>
        <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Bot name" placeholder="Name" />
        <Input value={username} onChange={(event) => setUsername(event.target.value)} aria-label="Bot username" placeholder="Username" />
        <Input value={description} onChange={(event) => setDescription(event.target.value)} aria-label="Bot description" placeholder="Description" />
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button type="submit">Create bot</Button>
      </form>
      {bots.isLoading ? <p role="status" className="text-sm text-muted">Loading bots…</p> : null}
      {bots.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(bots.error, "Bots could not be loaded.")}{" "}
          <button type="button" className="underline" onClick={() => void bots.refetch()}>
            Retry
          </button>
        </p>
      ) : null}
      {bots.data && bots.data.bots.length === 0 ? <p className="text-sm text-muted">No bots yet.</p> : null}
      {bots.data && bots.data.bots.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {bots.data.bots.map((bot) => (
            <button
              key={bot.id}
              type="button"
              className={`rounded-md border px-3 py-2 text-sm ${selected === bot.id ? "border-accent" : ""}`}
              onClick={() => setSelectedId(bot.id)}
            >
              {bot.displayName}
              <span className="ml-2 text-xs text-muted">@{bot.username}</span>
            </button>
          ))}
        </div>
      ) : null}
      {selected ? <BotEditor botId={selected} onDeleted={() => setSelectedId(null)} /> : null}
    </div>
  );
}

function BotEditor({ botId, onDeleted }: { botId: string; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const detail = useQuery({ queryKey: ["bot", botId], queryFn: () => api.bot(botId) });
  const [token, setToken] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [commandName, setCommandName] = useState("");
  const [commandDescription, setCommandDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function mint(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const created = await api.createBotToken(botId, label ? { label } : {});
      setToken(created.token);
      setLabel("");
      await queryClient.invalidateQueries({ queryKey: ["bot", botId] });
    } catch (caught) {
      setError(errorText(caught, "The token was not created."));
    }
  }

  async function addCommand(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.createCommand(botId, { name: commandName, description: commandDescription });
      setCommandName("");
      setCommandDescription("");
      await queryClient.invalidateQueries({ queryKey: ["bot", botId] });
    } catch (caught) {
      setError(errorText(caught, "The command was not registered."));
    }
  }

  async function removeBot() {
    setError(null);
    try {
      await api.deleteBot(botId);
      onDeleted();
      await queryClient.invalidateQueries({ queryKey: ["bots"] });
    } catch (caught) {
      setError(errorText(caught, "The bot was not deleted."));
    }
  }

  if (detail.isLoading) return <p className="text-sm text-muted">Loading bot…</p>;
  if (detail.isError || !detail.data) {
    return <p className="text-sm text-danger">{errorText(detail.error, "This bot is not available.")}</p>;
  }
  const bot = detail.data;

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{bot.displayName}</h2>
        <p className="mt-1 text-sm text-muted">
          Bot id <span className="font-mono text-foreground">{bot.id}</span>. A community manager installs it with this id. The bot then has the default member role.
        </p>
        {bot.description ? <p className="mt-2 text-sm">{bot.description}</p> : null}
      </div>
      <div>
        <h3 className="font-medium">Tokens</h3>
        <p className="mt-1 text-sm text-muted">The secret is shown once. Send it as Authorization: Bot. Logout does not revoke it.</p>
        {token ? (
          <p className="mt-2 break-all rounded-md border bg-surface px-3 py-2 font-mono text-xs" aria-label="Bot token">
            {token}
          </p>
        ) : null}
        <ul className="mt-3 space-y-2">
          {bot.tokens.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {item.label}
                {item.revokedAt ? <span className="ml-2 text-xs text-muted">revoked</span> : null}
              </span>
              {item.revokedAt ? null : (
                <button
                  type="button"
                  className="text-xs text-danger"
                  onClick={() => {
                    void api.revokeBotToken(botId, item.id).then(() => {
                      setToken(null);
                      void queryClient.invalidateQueries({ queryKey: ["bot", botId] });
                    });
                  }}
                >
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={(event) => void mint(event)} className="mt-3 flex flex-wrap items-center gap-2">
          <Input value={label} onChange={(event) => setLabel(event.target.value)} aria-label="Token label" placeholder="Label" className="max-w-xs" />
          <Button type="submit" variant="secondary">
            Create token
          </Button>
        </form>
      </div>
      <div>
        <h3 className="font-medium">Slash commands</h3>
        <p className="mt-1 text-sm text-muted">Members run these in a text channel. The bot reads pending commands from the API and answers with a message.</p>
        <ul className="mt-3 space-y-2">
          {bot.commands.map((command) => (
            <li key={command.id} className="flex items-center justify-between gap-3 text-sm">
              <span>
                <span className="font-mono">/{command.name}</span>
                <span className="ml-2 text-muted">{command.description}</span>
              </span>
              <button
                type="button"
                className="text-xs text-danger"
                onClick={() => {
                  void api.deleteCommand(botId, command.id).then(() => queryClient.invalidateQueries({ queryKey: ["bot", botId] }));
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={(event) => void addCommand(event)} className="mt-3 space-y-2">
          <Input value={commandName} onChange={(event) => setCommandName(event.target.value)} aria-label="Command name" placeholder="ping" />
          <Input
            value={commandDescription}
            onChange={(event) => setCommandDescription(event.target.value)}
            aria-label="Command description"
            placeholder="What the command does"
          />
          <Button type="submit" variant="secondary">
            Register command
          </Button>
        </form>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <Button type="button" variant="danger" onClick={() => void removeBot()}>
        Delete bot
      </Button>
    </section>
  );
}

export function CommunityBotsSection({ communityId }: { communityId: string }) {
  const queryClient = useQueryClient();
  const installed = useQuery({ queryKey: ["community-bots", communityId], queryFn: () => api.communityBots(communityId) });
  const [botId, setBotId] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function install(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.installBot(communityId, { botId: botId.trim() });
      setBotId("");
      await queryClient.invalidateQueries({ queryKey: ["community-bots", communityId] });
      await queryClient.invalidateQueries({ queryKey: ["members", communityId] });
      await queryClient.invalidateQueries({ queryKey: ["commands", communityId] });
    } catch (caught) {
      setError(errorText(caught, "The bot was not installed."));
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">Bots</h2>
      <p className="mt-1 text-sm text-muted">Installing adds the bot as a member with the default role. It does not grant management permissions.</p>
      {installed.isLoading ? <p className="mt-2 text-sm text-muted">Loading bots…</p> : null}
      {installed.isError ? <p className="mt-2 text-sm text-danger">{errorText(installed.error)}</p> : null}
      <ul className="mt-3 space-y-2">
        {installed.data?.bots.map((bot) => (
          <li key={bot.botId} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
            <span>
              {bot.displayName} <span className="text-muted">@{bot.username}</span>
            </span>
            <button
              type="button"
              className="text-xs text-danger"
              onClick={() => {
                void api.removeBot(communityId, bot.botId).then(() => {
                  void queryClient.invalidateQueries({ queryKey: ["community-bots", communityId] });
                  void queryClient.invalidateQueries({ queryKey: ["members", communityId] });
                });
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={(event) => void install(event)} className="mt-3 flex flex-wrap items-center gap-2">
        <Input value={botId} onChange={(event) => setBotId(event.target.value)} aria-label="Bot id" placeholder="Bot id" className="max-w-sm" />
        <Button type="submit" variant="secondary">
          Install
        </Button>
      </form>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
    </section>
  );
}

export function CommunityWebhooksSection({
  communityId,
  channels,
}: {
  communityId: string;
  channels: ChannelSummary[];
}) {
  const queryClient = useQueryClient();
  const webhooks = useQuery({ queryKey: ["webhooks", communityId], queryFn: () => api.webhooks(communityId) });
  const textChannels = channels.filter((channel) => channel.type === "text");
  const [channelId, setChannelId] = useState(textChannels[0]?.id ?? "");
  const [name, setName] = useState("");
  const [createdPath, setCreatedPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const created = await api.createWebhook(communityId, channelId, { name });
      setCreatedPath(created.executePath);
      setName("");
      await queryClient.invalidateQueries({ queryKey: ["webhooks", communityId] });
    } catch (caught) {
      setError(errorText(caught, "The webhook was not created."));
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">Incoming webhooks</h2>
      <p className="mt-1 text-sm text-muted">
        POST the execute path on the API with a JSON body. The token is in that path and is shown once. A keyword match is rejected. This does not scan files, and it does not call out to another server.
      </p>
      {createdPath ? (
        <p className="mt-2 break-all rounded-md border bg-surface px-3 py-2 font-mono text-xs" aria-label="Webhook path">
          {createdPath}
        </p>
      ) : null}
      {webhooks.isLoading ? <p className="mt-2 text-sm text-muted">Loading webhooks…</p> : null}
      {webhooks.isError ? <p className="mt-2 text-sm text-danger">{errorText(webhooks.error)}</p> : null}
      <ul className="mt-3 space-y-2">
        {webhooks.data?.webhooks.map((hook) => (
          <li key={hook.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
            <span>
              {hook.name}
              <span className="ml-2 text-xs text-muted">{textChannels.find((channel) => channel.id === hook.channelId)?.name ?? "channel"}</span>
            </span>
            <button
              type="button"
              className="text-xs text-danger"
              onClick={() => {
                void api.revokeWebhook(communityId, hook.id).then(() => queryClient.invalidateQueries({ queryKey: ["webhooks", communityId] }));
              }}
            >
              Revoke
            </button>
          </li>
        ))}
      </ul>
      {textChannels.length === 0 ? <p className="mt-3 text-sm text-muted">Add a text channel before creating a webhook.</p> : (
        <form onSubmit={(event) => void create(event)} className="mt-3 space-y-2">
          <label className="block text-sm">
            <span className="text-muted">Text channel</span>
            <select
              value={channelId}
              onChange={(event) => setChannelId(event.target.value)}
              className="mt-1 w-full rounded-md border bg-surface px-3 py-2"
              aria-label="Webhook channel"
            >
              {textChannels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name}
                </option>
              ))}
            </select>
          </label>
          <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Webhook name" placeholder="Name" />
          <Button type="submit" variant="secondary">
            Create webhook
          </Button>
        </form>
      )}
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
    </section>
  );
}
