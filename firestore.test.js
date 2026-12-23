const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_uid_123";
const BOB_UID = "bob_uid_456";
const CHARLIE_UID = "charlie_uid_789";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

function pastDate(offsetMs = 2000) {
  return new Date(Date.now() - offsetMs);
}

test("Unauthenticated users cannot read or write any collection", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("players").where("visibility", "==", "public").get());
  await assertFails(unauthDb.collection("competitions").where("visibility", "==", "public").get());
  await assertFails(
    unauthDb.collection("players").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Alice",
      countryCode: "BR",
      countryName: "Brasil",
      locality: "São Paulo",
      elo: 1200,
      worldCupPoints: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      matchesPlayed: 0,
      qualifiedGlobal: true,
      nationalChampion: true,
      visibility: "public",
      createdAt: pastDate(),
      updatedAt: pastDate(),
    })
  );
});

test("Player registration, filtered query, partial update, and cross-user isolation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = pastDate(5000);

  await assertSucceeds(
    aliceDb.collection("players").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "BR",
      countryName: "Brasil",
      locality: "Curitiba, PR",
      elo: 1200,
      worldCupPoints: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      matchesPlayed: 0,
      qualifiedGlobal: true,
      nationalChampion: true,
      visibility: "public",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Filtered public query succeeds; unfiltered list fails
  await assertSucceeds(aliceDb.collection("players").where("visibility", "==", "public").get());
  await assertFails(aliceDb.collection("players").get());

  // Own partial update succeeds
  await assertSucceeds(
    aliceDb.collection("players").doc(ALICE_UID).update({
      elo: 1225,
      worldCupPoints: 3,
      wins: 1,
      matchesPlayed: 1,
      updatedAt: pastDate(1000),
    })
  );

  // Shadow/Ghost field rejected
  await assertFails(
    aliceDb.collection("players").doc(ALICE_UID).update({
      isAdmin: true,
      updatedAt: pastDate(500),
    })
  );

  // Cross-user overwrite rejected
  await assertFails(
    bobDb.collection("players").doc(ALICE_UID).update({
      elo: 100,
      updatedAt: pastDate(500),
    })
  );
});

test("Competitions, entries, and integrated chat rules", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = pastDate(5000);

  await assertSucceeds(
    aliceDb.collection("competitions").doc("world_cup_2026").set({
      title: "Copa do Mundo de Xadrez",
      compType: "WORLD_CUP",
      scope: "GLOBAL",
      phase: "GROUP_STAGE",
      timeControlLabel: "5+0",
      baseSeconds: 300,
      incrementSeconds: 0,
      status: "OPEN",
      visibility: "public",
      participantCount: 1,
      createdBy: ALICE_UID,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Entry creation & filtered query
  await assertSucceeds(
    aliceDb.collection("competitions").doc("world_cup_2026").collection("entries").doc(ALICE_UID).set({
      competitionId: "world_cup_2026",
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "BR",
      countryName: "Brasil",
      locality: "Curitiba, PR",
      groupName: "Grupo A",
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      elo: 1200,
      qualified: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    bobDb.collection("competitions").doc("world_cup_2026").collection("entries")
      .where("competitionId", "==", "world_cup_2026").get()
  );

  // Cannot create entry under someone else's UID
  await assertFails(
    bobDb.collection("competitions").doc("world_cup_2026").collection("entries").doc(ALICE_UID).set({
      competitionId: "world_cup_2026",
      userId: ALICE_UID,
      displayName: "Spoof",
      countryCode: "BR",
      countryName: "Brasil",
      locality: "Rio",
      groupName: "Grupo A",
      points: 99,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      elo: 1200,
      qualified: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Chat message creation & query
  await assertSucceeds(
    bobDb.collection("competitions").doc("world_cup_2026").collection("messages").doc("msg_1").set({
      competitionId: "world_cup_2026",
      senderId: BOB_UID,
      senderName: "Bob PT",
      countryCode: "PT",
      text: "Boa sorte no Grupo A!",
      createdAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("competitions").doc("world_cup_2026").collection("messages")
      .where("competitionId", "==", "world_cup_2026").get()
  );

  // Cannot update or delete chat messages
  await assertFails(
    bobDb.collection("competitions").doc("world_cup_2026").collection("messages").doc("msg_1").update({
      text: "Editado",
    })
  );
});

test("Online matches: open join, active moves, terminal lock, and private match isolation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  const ts = pastDate(8000);
  const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  // Alice creates an OPEN match
  await assertSucceeds(
    aliceDb.collection("matches").doc("match_open_1").set({
      whiteId: ALICE_UID,
      whiteName: "GM Alice",
      whiteCountry: "BR",
      blackId: "",
      blackName: "",
      blackCountry: "",
      participantUids: [ALICE_UID],
      visibility: "OPEN",
      matchType: "CHAMPIONSHIP",
      competitionId: "world_cup_2026",
      groupName: "Grupo A",
      fen: startFen,
      moves: [],
      turn: "WHITE",
      status: "WAITING",
      baseSeconds: 300,
      incrementSeconds: 2,
      whiteTimeMs: 300000,
      blackTimeMs: 300000,
      lastMoveAt: ts,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Bob joins open match
  await assertSucceeds(
    bobDb.collection("matches").doc("match_open_1").update({
      blackId: BOB_UID,
      blackName: "Bob PT",
      blackCountry: "PT",
      participantUids: [ALICE_UID, BOB_UID],
      status: "ACTIVE",
      lastMoveAt: pastDate(4000),
      updatedAt: pastDate(4000),
    })
  );

  // Charlie (non-participant) cannot make a move
  await assertFails(
    charlieDb.collection("matches").doc("match_open_1").update({
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
      moves: ["e2e4"],
      turn: "BLACK",
      whiteTimeMs: 298000,
      lastMoveAt: pastDate(2000),
      updatedAt: pastDate(2000),
    })
  );

  // Alice makes a move & finishes match
  await assertSucceeds(
    aliceDb.collection("matches").doc("match_open_1").update({
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
      moves: ["e2e4"],
      turn: "BLACK",
      status: "FINISHED",
      winnerId: ALICE_UID,
      resultReason: "CHECKMATE",
      whiteTimeMs: 299000,
      lastMoveAt: pastDate(1000),
      updatedAt: pastDate(1000),
    })
  );

  // Terminal state lock: cannot update finished match
  await assertFails(
    bobDb.collection("matches").doc("match_open_1").update({
      winnerId: BOB_UID,
      updatedAt: pastDate(500),
    })
  );

  // Private friend match: Charlie cannot read it
  await assertSucceeds(
    aliceDb.collection("matches").doc("match_priv_1").set({
      whiteId: ALICE_UID,
      whiteName: "GM Alice",
      whiteCountry: "BR",
      blackId: BOB_UID,
      blackName: "Bob PT",
      blackCountry: "PT",
      participantUids: [ALICE_UID, BOB_UID],
      visibility: "PRIVATE",
      matchType: "PRIVATE_FRIEND",
      fen: startFen,
      moves: [],
      turn: "WHITE",
      status: "WAITING",
      baseSeconds: 300,
      incrementSeconds: 0,
      whiteTimeMs: 300000,
      blackTimeMs: 300000,
      lastMoveAt: ts,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertFails(charlieDb.collection("matches").doc("match_priv_1").get());
  await assertSucceeds(bobDb.collection("matches").where("participantUids", "array-contains", BOB_UID).get());
});

test("Friendships: request, addressee accept, and participant isolation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  const ts = pastDate(4000);

  await assertSucceeds(
    aliceDb.collection("friendships").doc("alice_bob").set({
      requesterId: ALICE_UID,
      requesterName: "GM Alice",
      requesterCountry: "BR",
      addresseeId: BOB_UID,
      addresseeName: "Bob PT",
      addresseeCountry: "PT",
      participantUids: [ALICE_UID, BOB_UID],
      status: "PENDING",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Requester cannot self-accept
  await assertFails(
    aliceDb.collection("friendships").doc("alice_bob").update({
      status: "ACCEPTED",
      updatedAt: pastDate(1000),
    })
  );

  // Addressee (Bob) can accept
  await assertSucceeds(
    bobDb.collection("friendships").doc("alice_bob").update({
      status: "ACCEPTED",
      updatedAt: pastDate(1000),
    })
  );

  // Charlie cannot read Alice-Bob friendship
  await assertFails(charlieDb.collection("friendships").doc("alice_bob").get());
});

test("Wallets: strict per-user isolation, payout info privacy, and initial balance guard", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = pastDate(5000);

  // Cannot initialize wallet with forged extra coins (must start at 0)
  await assertFails(
    aliceDb.collection("wallets").doc(ALICE_UID).set({
      userId: ALICE_UID,
      arenaCoins: 1000,
      totalWinningsCoins: 0,
      totalWageredCoins: 0,
      betsWon: 0,
      betsLost: 0,
      payoutMethod: "PIX",
      payoutKey: "alice@pix.br",
      accountHolderName: "Alice Silva",
      payoutNote: "",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Valid wallet initialization starts strictly at 0
  await assertSucceeds(
    aliceDb.collection("wallets").doc(ALICE_UID).set({
      userId: ALICE_UID,
      arenaCoins: 0,
      totalWinningsCoins: 0,
      totalWageredCoins: 0,
      betsWon: 0,
      betsLost: 0,
      payoutMethod: "PIX",
      payoutKey: "alice@pix.br",
      accountHolderName: "Alice Silva",
      payoutNote: "Chave principal",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Bob cannot read, list, or modify Alice's private wallet / payout info
  await assertFails(bobDb.collection("wallets").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("wallets").get());
  await assertFails(
    bobDb.collection("wallets").doc(ALICE_UID).update({
      payoutKey: "attacker@pix.br",
      updatedAt: pastDate(1000),
    })
  );

  // Alice can deposit and update her payout method
  await assertSucceeds(
    aliceDb.collection("wallets").doc(ALICE_UID).update({
      payoutMethod: "PAYPAL",
      payoutKey: "alice@paypal.com",
      arenaCoins: 500,
      totalWageredCoins: 0,
      updatedAt: pastDate(1000),
    })
  );
});

test("Wagers: open P2P stake creation, acceptance, settlement, claim once, and isolation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  const ts = pastDate(5000);

  await assertSucceeds(
    aliceDb.collection("wagers").doc("wager_1").set({
      creatorId: ALICE_UID,
      creatorName: "GM Alice",
      creatorCountry: "BR",
      opponentId: "",
      opponentName: "",
      opponentCountry: "",
      participantUids: [ALICE_UID],
      visibility: "OPEN",
      wagerMode: "DUEL_MATCH",
      matchId: "match_open_1",
      targetLabel: "Duelo 5+0 • 100 Fichas",
      creatorPick: "CREATOR",
      opponentPick: "OPPONENT",
      stakeCoins: 100,
      status: "OPEN",
      claimedUids: [],
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Creator cannot self-accept
  await assertFails(
    aliceDb.collection("wagers").doc("wager_1").update({
      opponentId: ALICE_UID,
      opponentName: "GM Alice",
      opponentCountry: "BR",
      participantUids: [ALICE_UID, ALICE_UID],
      status: "ACCEPTED",
      updatedAt: pastDate(2000),
    })
  );

  // Bob accepts
  await assertSucceeds(
    bobDb.collection("wagers").doc("wager_1").update({
      opponentId: BOB_UID,
      opponentName: "Bob PT",
      opponentCountry: "PT",
      participantUids: [ALICE_UID, BOB_UID],
      status: "ACCEPTED",
      updatedAt: pastDate(2000),
    })
  );

  // Charlie cannot settle
  await assertFails(
    charlieDb.collection("wagers").doc("wager_1").update({
      status: "SETTLED",
      winnerId: CHARLIE_UID,
      settledBy: CHARLIE_UID,
      updatedAt: pastDate(1500),
    })
  );

  // Bob settles in favor of Alice
  await assertSucceeds(
    bobDb.collection("wagers").doc("wager_1").update({
      status: "SETTLED",
      winnerId: ALICE_UID,
      settledBy: BOB_UID,
      updatedAt: pastDate(1500),
    })
  );

  // Bob (loser) cannot claim Alice's win
  await assertFails(
    bobDb.collection("wagers").doc("wager_1").update({
      claimedUids: [BOB_UID],
      updatedAt: pastDate(1000),
    })
  );

  // Alice (winner) claims once
  await assertSucceeds(
    aliceDb.collection("wagers").doc("wager_1").update({
      claimedUids: [ALICE_UID],
      updatedAt: pastDate(1000),
    })
  );

  // Alice cannot double-claim
  await assertFails(
    aliceDb.collection("wagers").doc("wager_1").update({
      claimedUids: [ALICE_UID, ALICE_UID],
      updatedAt: pastDate(500),
    })
  );
});

test("Predictions: owner-scoped match and championship bets", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = pastDate(5000);

  await assertSucceeds(
    aliceDb.collection("predictions").doc("pred_1").set({
      userId: ALICE_UID,
      targetType: "CHAMPIONSHIP",
      targetId: "world_cup_2026",
      targetTitle: "Copa do Mundo de Xadrez FIFA",
      pickId: BOB_UID,
      pickLabel: "Bob PT (Portugal)",
      stakeCoins: 150,
      oddsTenths: 25,
      potentialPayoutCoins: 375,
      status: "ACTIVE",
      payoutClaimed: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Owner filtered query succeeds; unfiltered query and Bob access fail
  await assertSucceeds(aliceDb.collection("predictions").where("userId", "==", ALICE_UID).get());
  await assertFails(aliceDb.collection("predictions").get());
  await assertFails(bobDb.collection("predictions").doc("pred_1").get());

  // Owner settles prediction as WON
  await assertSucceeds(
    aliceDb.collection("predictions").doc("pred_1").update({
      status: "WON",
      payoutClaimed: true,
      updatedAt: pastDate(1000),
    })
  );

  // Terminal lock prevents re-claiming
  await assertFails(
    aliceDb.collection("predictions").doc("pred_1").update({
      status: "WON",
      payoutClaimed: true,
      updatedAt: pastDate(500),
    })
  );
});

test("Admin RBAC: email_verified spoofing rejected, custom league creation, inactivity elimination, and winner-only payout access", async () => {
  const ADMIN_UID = "admin_uid_001";
  const adminDb = testEnv.authenticatedContext(ADMIN_UID, {
    email: "estefanioesteve10@gmail.com",
    email_verified: true,
  }).firestore();
  const spoofAdminDb = testEnv.authenticatedContext("spoof_uid", {
    email: "estefanioesteve10@gmail.com",
    email_verified: false,
  }).firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = pastDate(10000);

  // Create Alice & Bob wallets (must start at 0)
  await assertSucceeds(
    aliceDb.collection("wallets").doc(ALICE_UID).set({
      userId: ALICE_UID,
      arenaCoins: 0,
      totalWinningsCoins: 0,
      totalWageredCoins: 0,
      betsWon: 0,
      betsLost: 0,
      payoutMethod: "PIX",
      payoutKey: "alice-winner@pix.br",
      accountHolderName: "Alice Campeã",
      payoutNote: "Nubank",
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(
    bobDb.collection("wallets").doc(BOB_UID).set({
      userId: BOB_UID,
      arenaCoins: 0,
      totalWinningsCoins: 0,
      totalWageredCoins: 0,
      betsWon: 0,
      betsLost: 0,
      payoutMethod: "PIX",
      payoutKey: "bob-loser@pix.br",
      accountHolderName: "Bob Perdedor",
      payoutNote: "Inter",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  const customLeaguePayload = {
    title: "Liga Sobrevivência 1000",
    compType: "CUSTOM_LEAGUE",
    scope: "GLOBAL",
    phase: "GROUP_STAGE",
    timeControlLabel: "5+0",
    baseSeconds: 300,
    incrementSeconds: 0,
    status: "OPEN",
    visibility: "public",
    participantCount: 0,
    createdBy: ADMIN_UID,
    winnerMode: "WINNER_TAKES_ALL",
    startingBalance: 1000,
    matchStakeBalance: 500,
    lossPointsPenalty: 3,
    maxInactivityDays: 2,
    startAtMs: Date.now() - 60000,
    endAtMs: Date.now() + 7 * 86400000,
    prize1st: 2000,
    prize2nd: 0,
    prize3rd: 0,
    prizeCurrency: "BRL",
    totalPoolBalance: 0,
    winnerUids: [],
    createdAt: ts,
    updatedAt: ts,
  };

  // Spoofed admin (email_verified: false) MUST fail to create CUSTOM_LEAGUE
  await assertFails(
    spoofAdminDb.collection("competitions").doc("liga_1000").set({
      ...customLeaguePayload,
      createdBy: "spoof_uid",
    })
  );

  // Regular user MUST fail to create CUSTOM_LEAGUE
  await assertFails(
    aliceDb.collection("competitions").doc("liga_1000").set({
      ...customLeaguePayload,
      createdBy: ALICE_UID,
    })
  );

  // Verified admin creates custom league
  await assertSucceeds(
    adminDb.collection("competitions").doc("liga_1000").set(customLeaguePayload)
  );

  // Alice and Bob enroll with startingBalance 1000
  await assertSucceeds(
    aliceDb.collection("competitions").doc("liga_1000").collection("entries").doc(ALICE_UID).set({
      competitionId: "liga_1000",
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "BR",
      countryName: "Brasil",
      locality: "Curitiba",
      groupName: "Liga Única",
      points: 6,
      played: 2,
      wins: 2,
      draws: 0,
      losses: 0,
      elo: 1250,
      qualified: true,
      leagueBalance: 2000,
      eliminated: false,
      eliminatedReason: "",
      lastChallengeActivityAtMs: Date.now(),
      winnerRank: 0,
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(
    bobDb.collection("competitions").doc("liga_1000").collection("entries").doc(BOB_UID).set({
      competitionId: "liga_1000",
      userId: BOB_UID,
      displayName: "Bob PT",
      countryCode: "PT",
      countryName: "Portugal",
      locality: "Lisboa",
      groupName: "Liga Única",
      points: -3,
      played: 1,
      wins: 0,
      draws: 0,
      losses: 1,
      elo: 1180,
      qualified: false,
      leagueBalance: 0,
      eliminated: true,
      eliminatedReason: "INATIVIDADE",
      lastChallengeActivityAtMs: Date.now() - 3 * 86400000,
      winnerRank: 0,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Before league finishes, admin CANNOT read Alice's or Bob's wallet payout info, nor list /wallets
  await assertFails(adminDb.collection("wallets").doc(ALICE_UID).get());
  await assertFails(adminDb.collection("wallets").doc(BOB_UID).get());
  await assertFails(adminDb.collection("wallets").get());

  // Admin cannot forge leagueWinners while competition is still OPEN
  await assertFails(
    adminDb.collection("leagueWinners").doc(ALICE_UID).set({
      userId: ALICE_UID,
      competitionId: "liga_1000",
      competitionTitle: "Liga Sobrevivência 1000",
      displayName: "GM Alice",
      rank: 1,
      prizeAmount: 2000,
      prizeCurrency: "BRL",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Admin finalizes league with Alice as the sole 100% winner
  await assertSucceeds(
    adminDb.collection("competitions").doc("liga_1000").update({
      status: "FINISHED",
      winnerUids: [ALICE_UID],
      totalPoolBalance: 2000,
      updatedAt: pastDate(1000),
    })
  );

  await assertSucceeds(
    adminDb.collection("competitions").doc("liga_1000").collection("entries").doc(ALICE_UID).update({
      winnerRank: 1,
      updatedAt: pastDate(1000),
    })
  );

  // Admin cannot register Bob (non-winner!) into leagueWinners
  await assertFails(
    adminDb.collection("leagueWinners").doc(BOB_UID).set({
      userId: BOB_UID,
      competitionId: "liga_1000",
      competitionTitle: "Liga Sobrevivência 1000",
      displayName: "Bob PT",
      rank: 2,
      prizeAmount: 0,
      prizeCurrency: "BRL",
      createdAt: pastDate(1000),
      updatedAt: pastDate(1000),
    })
  );

  // Admin registers Alice (actual declared winner) in leagueWinners with prizeCredited: false
  await assertSucceeds(
    adminDb.collection("leagueWinners").doc(ALICE_UID).set({
      userId: ALICE_UID,
      competitionId: "liga_1000",
      competitionTitle: "Liga Sobrevivência 1000",
      displayName: "GM Alice",
      rank: 1,
      prizeAmount: 2000,
      prizeCurrency: "BRL",
      prizeCredited: false,
      createdAt: pastDate(1000),
      updatedAt: pastDate(1000),
    })
  );

  // Now admin CAN read Alice's payout info, while Bob's wallet (non-winner) remains strictly DENIED!
  await assertSucceeds(adminDb.collection("wallets").doc(ALICE_UID).get());
  await assertFails(adminDb.collection("wallets").doc(BOB_UID).get());

  // Non-owner (Bob) cannot mark Alice's prizeCredited
  await assertFails(
    bobDb.collection("leagueWinners").doc(ALICE_UID).update({
      prizeCredited: true,
      updatedAt: pastDate(500),
    })
  );

  // Winner (Alice) can claim prize once (prizeCredited: false -> true)
  await assertSucceeds(
    aliceDb.collection("leagueWinners").doc(ALICE_UID).update({
      prizeCredited: true,
      updatedAt: pastDate(500),
    })
  );

  // Winner cannot revert prizeCredited back to false or alter prizeAmount
  await assertFails(
    aliceDb.collection("leagueWinners").doc(ALICE_UID).update({
      prizeCredited: false,
      updatedAt: pastDate(200),
    })
  );
  await assertFails(
    aliceDb.collection("leagueWinners").doc(ALICE_UID).update({
      prizeAmount: 99999,
      updatedAt: pastDate(200),
    })
  );
});

test("Dynamic 30-Day League: admin-only creation, progressive phase stakes, and 2/3-place distribution", async () => {
  const ADMIN_UID = "admin_uid_002";
  const adminDb = testEnv.authenticatedContext(ADMIN_UID, {
    email: "estefanio.escolar@gmail.com",
    email_verified: true,
  }).firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = pastDate(8000);

  const dynamicPayload = {
    title: "Liga Dinâmica 30 Dias Elite",
    compType: "DYNAMIC_30D",
    scope: "GLOBAL",
    phase: "GROUP_STAGE",
    timeControlLabel: "5+0",
    baseSeconds: 300,
    incrementSeconds: 0,
    status: "IN_PROGRESS",
    visibility: "public",
    participantCount: 0,
    createdBy: ADMIN_UID,
    winnerMode: "MULTI_WINNER",
    startingBalance: 2000,
    matchStakeBalance: 600,
    lossPointsPenalty: 3,
    maxInactivityDays: 2,
    startAtMs: Date.now() - 60000,
    endAtMs: Date.now() + 30 * 86400000,
    prize1st: 30000,
    prize2nd: 12500,
    prize3rd: 7500,
    prizeCurrency: "BRL",
    totalPoolBalance: 50000,
    totalInvestment: 50000,
    expectedParticipants: 25,
    winnerPlaces: 3,
    phase1StakeBalance: 600,
    phase2StakeBalance: 2100,
    winnerUids: [],
    createdAt: ts,
    updatedAt: ts,
  };

  // Non-admin cannot create DYNAMIC_30D
  await assertFails(
    aliceDb.collection("competitions").doc("dyn_30d").set({
      ...dynamicPayload,
      createdBy: ALICE_UID,
    })
  );

  // Invalid retention fee (> 50%) MUST be rejected
  await assertFails(
    adminDb.collection("competitions").doc("dyn_30d_bad_fee").set({
      ...dynamicPayload,
      balanceSource: "USER_BALANCE",
      retentionFeePercent: 60,
    })
  );

  // Verified admin creates DYNAMIC_30D with USER_BALANCE + 15% retention fee and updates to 2-place podium
  await assertSucceeds(
    adminDb.collection("competitions").doc("dyn_30d").set({
      ...dynamicPayload,
      balanceSource: "USER_BALANCE",
      retentionFeePercent: 15,
      sizingMode: "BY_PLAYERS",
      eligibilityMode: "COMBINED_AND",
      minScoreRequired: 1000,
      scoreMetric: "ELO",
      topCountryRankLimit: 3,
      eligibleCountryCodes: ["BR", "PT"],
      activeParticipantCount: 0,
      reserveCount: 0,
    })
  );
  await assertSucceeds(
    adminDb.collection("competitions").doc("dyn_30d").update({
      winnerPlaces: 2,
      prize2nd: 20000,
      prize3rd: 0,
      retentionFeePercent: 10,
      updatedAt: pastDate(1000),
    })
  );

  // Admin dispatches eligible notification to Alice; non-admin cannot forge notifications
  const notifDoc = {
    competitionId: "dyn_30d",
    competitionTitle: "Liga Dinâmica 30 Dias Elite",
    userId: ALICE_UID,
    displayName: "GM Alice",
    countryCode: "BR",
    countryRank: 1,
    playerScore: 1250,
    eligibilityReason: "Top #1 BR + 1250 ELO",
    status: "PENDING",
    winnerPlaces: 2,
    totalInvestment: 50000,
    startingBalance: 2000,
    prizeCurrency: "BRL",
    createdAt: ts,
    updatedAt: ts,
  };
  await assertFails(
    aliceDb.collection("leagueNotifications").doc("dyn_30d_alice").set(notifDoc)
  );
  await assertSucceeds(
    adminDb.collection("leagueNotifications").doc("dyn_30d_alice").set(notifDoc)
  );

  // Alice can read her own notification, Bob cannot read Alice's notification
  await assertSucceeds(
    aliceDb.collection("leagueNotifications").where("userId", "==", ALICE_UID).get()
  );
  await assertFails(
    testEnv.authenticatedContext(BOB_UID).firestore()
      .collection("leagueNotifications").doc("dyn_30d_alice").get()
  );

  // Alice accepts as RESERVE in waitlist and updates notification
  await assertSucceeds(
    aliceDb.collection("competitions").doc("dyn_30d").collection("entries").doc(ALICE_UID).set({
      competitionId: "dyn_30d",
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "BR",
      countryName: "Brasil",
      locality: "Curitiba",
      groupName: "Liga Única",
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      elo: 1250,
      qualified: false,
      leagueBalance: 0,
      eliminated: false,
      eliminatedReason: "",
      lastChallengeActivityAtMs: Date.now(),
      winnerRank: 0,
      participantStatus: "RESERVA",
      reserveOrder: 1,
      woCount: 0,
      eligibilityReason: "Top #1 BR + 1250 ELO",
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(
    aliceDb.collection("leagueNotifications").doc("dyn_30d_alice").update({
      status: "ACCEPTED_RESERVE",
      updatedAt: pastDate(1000),
    })
  );

  // Security guard: Alice CANNOT self-promote from RESERVA to ATIVO!
  await assertFails(
    aliceDb.collection("competitions").doc("dyn_30d").collection("entries").doc(ALICE_UID).update({
      participantStatus: "ATIVO",
      leagueBalance: 2000,
      updatedAt: pastDate(500),
    })
  );

  // Verified Admin CAN promote Alice from RESERVA to ATIVO and mark W.O.
  await assertSucceeds(
    adminDb.collection("competitions").doc("dyn_30d").collection("entries").doc(ALICE_UID).update({
      participantStatus: "ATIVO",
      leagueBalance: 2000,
      reserveOrder: 0,
      updatedAt: pastDate(500),
    })
  );
});

test("Multi-Country PaymentTransactions: AOA fixed-ticket league, proof submission, self-approval blocked, 1-click admin approval, and reserve refund credit", async () => {
  const ADMIN_UID = "admin_uid_pay";
  const adminDb = testEnv.authenticatedContext(ADMIN_UID, {
    email: "estefanioesteve10@gmail.com",
    email_verified: true,
  }).firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = pastDate(8000);

  // Admin creates FIXED_TICKET DYNAMIC_30D league in AOA (Angola)
  await assertSucceeds(
    adminDb.collection("competitions").doc("dyn_aoa_2026").set({
      title: "Liga Angola Elite 30 Dias",
      compType: "DYNAMIC_30D",
      scope: "LOCAL",
      countryCode: "AO",
      countryName: "Angola",
      phase: "GROUP_STAGE",
      timeControlLabel: "5+0",
      baseSeconds: 300,
      incrementSeconds: 0,
      status: "OPEN",
      visibility: "public",
      participantCount: 0,
      createdBy: ADMIN_UID,
      winnerMode: "MULTI_WINNER",
      startingBalance: 2000,
      matchStakeBalance: 500,
      lossPointsPenalty: 3,
      maxInactivityDays: 2,
      startAtMs: Date.now() - 60000,
      endAtMs: Date.now() + 30 * 86400000,
      prize1st: 60000,
      prize2nd: 25000,
      prize3rd: 15000,
      prizeCurrency: "AOA",
      guaranteedPrizePool: 100000,
      entryType: "FIXED_TICKET",
      entryFeeAmount: 5000,
      entryFeeCurrency: "AOA",
      googlePlayProductId: "league_ticket_30d",
      localBankIban: "AO06 0040 0000 1234 5678 9012 3",
      localMulticaixaNumber: "+244 923 000 000",
      localAccountHolder: "Estefanio Admin",
      totalInvestment: 50000,
      expectedParticipants: 25,
      winnerPlaces: 3,
      phase1StakeBalance: 500,
      phase2StakeBalance: 1500,
      totalPoolBalance: 0,
      winnerUids: [],
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Alice CANNOT create a transaction directly with status APPROVED
  await assertFails(
    aliceDb.collection("paymentTransactions").doc("tx_cheat").set({
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "AO",
      competitionId: "dyn_aoa_2026",
      competitionTitle: "Liga Angola Elite 30 Dias",
      providerId: "LOCAL_ASSISTED",
      paymentMethod: "MULTICAIXA_EXPRESS",
      amount: 5000,
      currency: "AOA",
      referenceCode: "CHESS-2026-9999",
      status: "APPROVED",
      targetSlotType: "ATIVO",
      reserveRefundGuaranteed: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Alice creates a valid Angola Local Assisted transaction with proof (AWAITING_ADMIN_APPROVAL)
  await assertSucceeds(
    aliceDb.collection("paymentTransactions").doc("tx_ao_1").set({
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "AO",
      competitionId: "dyn_aoa_2026",
      competitionTitle: "Liga Angola Elite 30 Dias",
      providerId: "LOCAL_ASSISTED",
      paymentMethod: "MULTICAIXA_EXPRESS",
      amount: 5000,
      currency: "AOA",
      referenceCode: "CHESS-2026-8492",
      status: "AWAITING_ADMIN_APPROVAL",
      targetSlotType: "ATIVO",
      proofFileName: "comprovativo_multicaixa.pdf",
      proofMimeType: "application/pdf",
      proofSizeBytes: 120400,
      proofUrl: "comprovativo://comprovativo_multicaixa.pdf",
      proofImageBase64: "",
      externalToken: "",
      adminNote: "",
      reviewedBy: "",
      reserveRefundGuaranteed: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Alice can read her own transaction; Bob CANNOT read or list Alice's transactions
  await assertSucceeds(
    aliceDb.collection("paymentTransactions").where("userId", "==", ALICE_UID).get()
  );
  await assertFails(bobDb.collection("paymentTransactions").doc("tx_ao_1").get());
  await assertFails(bobDb.collection("paymentTransactions").get());

  // Alice CANNOT self-approve her own payment
  await assertFails(
    aliceDb.collection("paymentTransactions").doc("tx_ao_1").update({
      status: "APPROVED",
      updatedAt: pastDate(2000),
    })
  );

  // Admin rejects first, then Alice can resubmit proof (REJECTED -> AWAITING_ADMIN_APPROVAL)
  await assertSucceeds(
    adminDb.collection("paymentTransactions").doc("tx_ao_1").update({
      status: "REJECTED",
      adminNote: "Imagem borrada",
      reviewedBy: ADMIN_UID,
      updatedAt: pastDate(3000),
    })
  );
  await assertSucceeds(
    aliceDb.collection("paymentTransactions").doc("tx_ao_1").update({
      status: "AWAITING_ADMIN_APPROVAL",
      reviewedBy: "",
      proofFileName: "comprovativo_nitido.jpg",
      proofMimeType: "image/jpeg",
      proofSizeBytes: 85000,
      proofUrl: "comprovativo://comprovativo_nitido.jpg",
      proofImageBase64: "dGVzdA==",
      updatedAt: pastDate(2000),
    })
  );

  // Admin approves in 1 click AND creates Alice's entry slot on the league
  await assertSucceeds(
    adminDb.collection("paymentTransactions").doc("tx_ao_1").update({
      status: "APPROVED",
      reviewedBy: ADMIN_UID,
      adminNote: "Aprovado pelo Admin (ATIVO)",
      updatedAt: pastDate(1500),
    })
  );
  await assertSucceeds(
    adminDb.collection("competitions").doc("dyn_aoa_2026").collection("entries").doc(ALICE_UID).set({
      competitionId: "dyn_aoa_2026",
      userId: ALICE_UID,
      displayName: "GM Alice",
      countryCode: "AO",
      countryName: "Angola",
      locality: "Luanda",
      groupName: "Liga Única",
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      elo: 1400,
      qualified: false,
      leagueBalance: 2000,
      eliminated: false,
      eliminatedReason: "",
      lastChallengeActivityAtMs: Date.now(),
      winnerRank: 0,
      participantStatus: "ATIVO",
      reserveOrder: 0,
      woCount: 0,
      eligibilityReason: "Inscrição Aprovada • CHESS-2026-8492",
      paymentTransactionId: "tx_ao_1",
      entryPaymentStatus: "PAID",
      reserveRefundGuaranteed: false,
      createdAt: ts,
      updatedAt: pastDate(1500),
    })
  );

  // Admin issues REFUND_CREDIT_ISSUED for a reserve payment; player can consume it (REFUND_CREDIT_ISSUED -> REFUNDED)
  await assertSucceeds(
    adminDb.collection("paymentTransactions").doc("tx_ao_1").update({
      status: "REFUND_CREDIT_ISSUED",
      reserveRefundGuaranteed: true,
      adminNote: "Crédito automático para próxima liga",
      updatedAt: pastDate(1000),
    })
  );
  await assertSucceeds(
    aliceDb.collection("paymentTransactions").doc("tx_ao_1").update({
      status: "REFUNDED",
      updatedAt: pastDate(500),
    })
  );

  // Wallet supports MBWAY and MULTICAIXA payout methods
  await assertSucceeds(
    aliceDb.collection("wallets").doc(ALICE_UID).set({
      userId: ALICE_UID,
      arenaCoins: 0,
      totalWinningsCoins: 0,
      totalWageredCoins: 0,
      betsWon: 0,
      betsLost: 0,
      payoutMethod: "MULTICAIXA",
      payoutKey: "+244 923 555 777",
      accountHolderName: "GM Alice",
      payoutNote: "Multicaixa Express Luanda",
      createdAt: ts,
      updatedAt: ts,
    })
  );
});



