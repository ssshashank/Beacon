import { Title } from '@solidjs/meta';
import { Loading } from 'solid-js';
import { BeaconLoader } from './global/components/_common/loader';
import { paths, Router } from './router';
import './App.css';

// The app root: the router and the site-wide layout live here. Pages are
// the modules under src/routes.
export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>Beacon</Title>
          <Loading
            fallback={
              <main class="w-screen h-screen bg-[#0a0a0b] flex items-center justify-center">
                <BeaconLoader size={52} />
              </main>
            }>
            {props.children}
          </Loading>
        </>
      )}
    </Router>
  );
}
