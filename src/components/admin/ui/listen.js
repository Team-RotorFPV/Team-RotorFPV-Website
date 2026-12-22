import { onSnapshot } from 'firebase/firestore';

const PATIENCE_MS = 12000;

/**
 * onSnapshot for the admin, which must not mistake "not here yet" for "there is
 * nothing": without a connection Firestore answers from its own empty memory, and
 * saving over that would lose what is really stored. `onData` is first called
 * with an answer from the server. `onFail` is called when the read is refused or
 * takes too long; the data can still arrive after that.
 */
export default function listen(source, onData, onFail) {
  let arrived = false;
  const patience = setTimeout(onFail, PATIENCE_MS);
  const stop = onSnapshot(source, { includeMetadataChanges: true }, (snapshot) => {
    if (!arrived && snapshot.metadata.fromCache) return;
    arrived = true;
    clearTimeout(patience);
    onData(snapshot);
  }, (error) => {
    clearTimeout(patience);
    console.error('Could not load data for the admin:', error);
    onFail();
  });
  return () => {
    clearTimeout(patience);
    stop();
  };
}
