import React, { Suspense, use } from 'react';
import lazy from 'driveline/lazy';

const Chunk = lazy(() => import('./Chunk'));

function Slow({ promise }) {
  const text = use(promise);

  return <p id="slow">{text}</p>;
}

function App({ promise, crash, bare }) {
  if (crash) {
    throw new Error('Expected shell error');
  }

  // a Suspense boundary without fallback as root, like in the examples
  if (bare) {
    return (
      <Suspense>
        <Chunk />
        {promise && <Slow promise={promise} />}
      </Suspense>
    );
  }

  return (
    <main>
      <Suspense fallback={<p>Loading chunk</p>}>
        <Chunk />
      </Suspense>
      {promise && (
        <Suspense fallback={<p id="fallback">Loading</p>}>
          <Slow promise={promise} />
        </Suspense>
      )}
    </main>
  );
}

export default App;
