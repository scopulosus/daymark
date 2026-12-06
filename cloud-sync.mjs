import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getFirestore, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

function readPlanner(snapshot, emptyPlanner) {
  if (!snapshot.exists()) return { planner: emptyPlanner(), revision: 0 };
  const { payload, revision } = snapshot.data();
  const planner = JSON.parse(payload);
  if (!Number.isSafeInteger(revision) || revision < 1 || planner?.version !== 1 ||
      !Array.isArray(planner.tasks) || !Array.isArray(planner.events)) {
    throw new Error("The synced planner could not be read.");
  }
  return { planner, revision };
}

export function connectCloud(config, emptyPlanner) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const database = getFirestore(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  const plannerRef = (uid) => doc(database, "planners", uid);

  return {
    onAccount: (receive, fail) => onAuthStateChanged(auth, receive, fail),
    signIn: () => signInWithPopup(auth, provider),
    signOut: () => signOut(auth),
    watch(uid, receive, fail) {
      return onSnapshot(plannerRef(uid), { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata.hasPendingWrites || auth.currentUser?.uid !== uid) return;
        let data;
        try {
          data = readPlanner(snapshot, emptyPlanner);
        } catch (error) {
          fail(error);
          return;
        }
        receive(data, !snapshot.metadata.fromCache);
      }, fail);
    },
    update(uid, change) {
      const ref = plannerRef(uid);
      return runTransaction(database, async (transaction) => {
        if (auth.currentUser?.uid !== uid) throw new Error("Your account changed.");
        const latest = readPlanner(await transaction.get(ref), emptyPlanner);
        const result = change(latest.planner);
        if (result.planner === latest.planner) return { ...result, revision: latest.revision };

        const payload = JSON.stringify(result.planner);
        if (new TextEncoder().encode(payload).length > 950_000) {
          throw Object.assign(new Error("This planner is too large to sync."), { code: "planner-too-large" });
        }
        const revision = latest.revision + 1;
        transaction.set(ref, { payload, revision });
        return { ...result, revision };
      });
    },
  };
}
