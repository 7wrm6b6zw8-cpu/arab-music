/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "402b66900e731ca748771b6fc5e7a068"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "52ffdd424a4ee4581f0e700169343c93"
  }, {
    "url": "pwa-512x512.png",
    "revision": "938f447efd54d2e1c65efaf4605ee95f"
  }, {
    "url": "pwa-192x192.png",
    "revision": "ab3ed0cfb097f1e0faa20471c761b7e3"
  }, {
    "url": "index.html",
    "revision": "744c91b1433b357277deb9c935a8d0fa"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "1760db44aa7083eb3743bc2bb12d3be4"
  }, {
    "url": "mood_your_sound_1797084561847-DbTBH1zR.jpg",
    "revision": null
  }, {
    "url": "mood_sad_chill_1797084561957-DcVVZcL7.jpg",
    "revision": null
  }, {
    "url": "mood_romantic_1797084561032-Do_RUtyr.jpg",
    "revision": null
  }, {
    "url": "mood_golden_heritage_1797084562485-CU8I8X2i.jpg",
    "revision": null
  }, {
    "url": "mood_global_stage_1797084562168-C7QT6EgC.jpg",
    "revision": null
  }, {
    "url": "mood_cairo_street_1797084562738-D6WMSF6_.jpg",
    "revision": null
  }, {
    "url": "index-CvaDwTro.css",
    "revision": null
  }, {
    "url": "index-BTHMhb98-fix1.js",
    "revision": null
  }, {
    "url": "bodo_suno_crimson_1797087959217-Q5nQ7MMj.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "1760db44aa7083eb3743bc2bb12d3be4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "ab3ed0cfb097f1e0faa20471c761b7e3"
  }, {
    "url": "pwa-512x512.png",
    "revision": "938f447efd54d2e1c65efaf4605ee95f"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "52ffdd424a4ee4581f0e700169343c93"
  }, {
    "url": "manifest.webmanifest",
    "revision": "71ea61dba3198e90222f45729b56f4e2"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
