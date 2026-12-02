const createDocSnapshot = (id = 'mock-doc', data = null) => ({
  id,
  exists: () => data !== null,
  data: () => data,
});

const createQuerySnapshot = (docs = []) => ({
  docs,
  empty: docs.length === 0,
  size: docs.length,
  forEach: fn => docs.forEach(fn),
});

const docRef = (path = 'mock/doc') => ({
  id: path.split('/').pop() || 'mock-doc',
  path,
  collection: sub => collectionRef(`${path}/${sub}`),
  onSnapshot: jest.fn((onNext) => {
    if (typeof onNext === 'function') {
      onNext(createDocSnapshot(path.split('/').pop(), null));
    }
    return () => {};
  }),
});

const collectionRef = (path = 'mock') => ({
  path,
  doc: (id = 'mock-doc') => docRef(`${path}/${id}`),
  onSnapshot: jest.fn((onNext) => {
    if (typeof onNext === 'function') {
      onNext(createQuerySnapshot([]));
    }
    return () => {};
  }),
});

const firestoreInstance = {
  collection: path => collectionRef(path),
  doc: path => docRef(path),
};

function getFirestore() {
  return firestoreInstance;
}

function collection(parent, ...segments) {
  const base = parent?.path ? `${parent.path}/` : '';
  return collectionRef(`${base}${segments.join('/')}`);
}

function doc(parent, ...segments) {
  const base = parent?.path ? `${parent.path}/` : '';
  return docRef(`${base}${segments.join('/')}`);
}

const query = jest.fn((target, ..._constraints) => target);
const where = jest.fn((field, op, value) => ({ type: 'where', field, op, value }));
const orderBy = jest.fn((field, dir = 'asc') => ({ type: 'orderBy', field, dir }));
const limit = jest.fn(n => ({ type: 'limit', n }));
const startAfter = jest.fn(cursor => ({ type: 'startAfter', cursor }));
const onSnapshot = jest.fn((target, observerOrNext) => {
  const cb = typeof observerOrNext === 'function' ? observerOrNext : observerOrNext?.next;
  if (typeof cb === 'function') {
    const isCollection = target && typeof target.doc === 'function';
    cb(isCollection ? createQuerySnapshot([]) : createDocSnapshot(target?.id, null));
  }
  return () => {};
});
const getDoc = jest.fn(async target => createDocSnapshot(target?.id, null));
const getDocs = jest.fn(async () => createQuerySnapshot([]));
const setDoc = jest.fn(async () => {});
const addDoc = jest.fn(async ref => docRef(`${ref?.path || 'col'}/new-id`));
const updateDoc = jest.fn(async () => {});
const deleteDoc = jest.fn(async () => {});
const serverTimestamp = jest.fn(() => new Date());
const increment = jest.fn(n => n);

const Timestamp = {
  now: () => ({ toDate: () => new Date(), toMillis: () => Date.now() }),
  fromDate: date => ({ toDate: () => date, toMillis: () => date.getTime() }),
};

const firestore = () => firestoreInstance;

module.exports = firestore;
module.exports.default = firestore;
module.exports.getFirestore = getFirestore;
module.exports.collection = collection;
module.exports.doc = doc;
module.exports.query = query;
module.exports.where = where;
module.exports.orderBy = orderBy;
module.exports.limit = limit;
module.exports.startAfter = startAfter;
const _onSnapshot = onSnapshot;
module.exports.onSnapshot = _onSnapshot;
module.exports.getDoc = getDoc;
module.exports.getDocs = getDocs;
module.exports.setDoc = setDoc;
module.exports.addDoc = addDoc;
module.exports.updateDoc = updateDoc;
module.exports.deleteDoc = deleteDoc;
module.exports.serverTimestamp = serverTimestamp;
module.exports.increment = increment;
module.exports.Timestamp = Timestamp;
