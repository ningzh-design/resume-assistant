#!/usr/bin/env node
// Mailbox scan through the macOS Mail app, for application-log reconciliation.
// A mail connector can silently omit some messages (for example every message
// from one sender domain), so reconciliation lists the same window here as well
// and compares. Read-only: it never moves, flags, deletes
// or sends mail, and it never edits the log.
//
//   npm run mail-scan -- --since 2026-10-07T12:00 [--account "Work"] [--grep "application|interview"]
//   npm run mail-scan -- --show "<message-id>" [--account me@example.com]
//
// --since is local Mac time. Scans All Mail, INBOX, Sent Mail, Spam and Trash of each
// account, deduplicated by Message-ID within an account. --account takes a Mail account
// name or one of its email addresses. Default: the accounts listed in workspace.config.json
// → mail.accounts; when that list is empty, every account set up in Mail.
// Times are shown in this computer's time zone.

import { execFileSync } from "node:child_process";
import process from "node:process";
import { loadWorkspaceConfig } from "./lib/workspace-config.mjs";

const MAILBOXES = ["All Mail", "INBOX", "Sent Mail", "Spam", "Trash"];

function parseArgs(argv) {
  const args = { accounts: [], since: null, grep: null, show: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`${flag} needs a value`);
      i += 1;
      return value;
    };
    if (flag === "--since") args.since = next();
    else if (flag === "--account") args.accounts.push(next());
    else if (flag === "--grep") args.grep = next();
    else if (flag === "--show") args.show = next();
    else if (flag === "--json") args.json = true;
    else throw new Error(`Unknown option: ${flag}`);
  }
  // An empty list means every account in Mail.
  if (!args.accounts.length) args.accounts = [...loadWorkspaceConfig().mail.accounts];
  if (!args.show && !args.since) throw new Error("Use --since <YYYY-MM-DD[THH:MM]> or --show <message-id>");
  if (args.since && Number.isNaN(new Date(args.since).getTime())) throw new Error(`Bad --since date: ${args.since}`);
  return args;
}

// JXA source run by osascript. Input arrives as JSON in argv; output is JSON.
const JXA = String.raw`
function run(argv) {
  const input = JSON.parse(argv[0]);
  const Mail = Application("Mail");
  const result = { messages: [], missing: [] };
  const seen = {};
  const allAccounts = Mail.accounts();
  const targets = input.accounts.length
    ? input.accounts.map((name) => {
        const wanted = name.toLowerCase();
        return { name, account: allAccounts.find((a) => a.name().toLowerCase() === wanted
          || a.emailAddresses().some((addr) => addr.toLowerCase() === wanted)) };
      })
    : allAccounts.map((a) => ({ name: a.name(), account: a }));
  result.accounts = targets.filter((t) => t.account).map((t) => t.name);
  for (const target of targets) {
    const accountName = target.name;
    const account = target.account;
    if (!account) { result.missing.push(accountName); continue; }
    for (const boxName of input.mailboxes) {
      let box;
      try { box = account.mailboxes.byName(boxName); box.name(); } catch (e) { continue; }
      let found;
      if (input.show) found = box.messages.whose({ messageId: input.show });
      else found = box.messages.whose({ dateReceived: { _greaterThan: new Date(input.since) } });
      const ids = found.messageId();
      if (!ids.length) continue;
      const dates = found.dateReceived(), senders = found.sender(), subjects = found.subject();
      for (let i = 0; i < ids.length; i += 1) {
        const key = accountName + "|" + ids[i];
        if (seen[key]) { seen[key].mailboxes.push(boxName); continue; }
        const item = { account: accountName, mailboxes: [boxName], messageId: ids[i],
          received: dates[i].toISOString(), from: senders[i], subject: subjects[i] };
        if (input.show) {
          const m = found[i];
          item.to = m.toRecipients.address().join(", ");
          item.body = m.content();
        }
        seen[key] = item;
        result.messages.push(item);
      }
      if (input.show && result.messages.length) return JSON.stringify(result);
    }
  }
  return JSON.stringify(result);
}`;

function runJxa(input) {
  const raw = execFileSync("osascript", ["-l", "JavaScript", "-e", JXA, JSON.stringify(input)], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 300_000,
  });
  return JSON.parse(raw);
}

function localTime(iso) {
  return new Date(iso).toLocaleString("sv-SE").slice(0, 16);
}

function cell(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const input = {
    accounts: args.accounts,
    mailboxes: MAILBOXES,
    since: args.since ? new Date(args.since).toISOString() : null,
    show: args.show,
  };
  let result;
  try {
    result = runJxa(input);
  } catch (error) {
    console.error("Mail app scan failed. Mail must be installed and set up, and the terminal must be allowed to control Mail (System Settings > Privacy & Security > Automation).");
    console.error(String(error.stderr || error.message).trim());
    process.exit(1);
  }
  for (const name of result.missing) console.error(`Account not found in Mail: ${name}`);

  let messages = result.messages.sort((a, b) => a.received.localeCompare(b.received));
  if (args.grep) {
    const pattern = new RegExp(args.grep, "i");
    messages = messages.filter((m) => pattern.test(`${m.from} ${m.subject}`));
  }
  if (args.json) {
    console.log(JSON.stringify(messages, null, 2));
    return;
  }
  if (args.show) {
    if (!messages.length) {
      console.log(`No message with Message-ID ${args.show}`);
      return;
    }
    const m = messages[0];
    console.log(`Received: ${localTime(m.received)} (local)\nAccount: ${m.account} (${m.mailboxes.join(", ")})\nFrom: ${m.from}\nTo: ${m.to}\nSubject: ${m.subject}\nMessage-ID: ${m.messageId}\n\n${m.body}`);
    return;
  }
  console.log(`Mail app scan since ${args.since} (local) · accounts: ${(result.accounts || args.accounts).join(", ") || "none found"} · ${messages.length} messages\n`);
  console.log("| Received (local) | Account | Mailboxes | From | Subject | Message-ID |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  for (const m of messages) {
    console.log(`| ${localTime(m.received)} | ${m.account} | ${m.mailboxes.join(", ")} | ${cell(m.from)} | ${cell(m.subject)} | ${cell(m.messageId)} |`);
  }
}

main();
