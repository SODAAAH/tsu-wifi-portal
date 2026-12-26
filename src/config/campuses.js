'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

function versionedUrl(assetPath) {
  try {
    const filePath = path.join(PUBLIC_DIR, assetPath.replace(/^\//, ''));
    const hash = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').slice(0, 8);
    return `${assetPath}?v=${hash}`;
  } catch {
    return assetPath;
  }
}

function versionedSrcset(srcset) {
  return srcset
    .split(',')
    .map((entry) => {
      const [url, descriptor] = entry.trim().split(/\s+/);
      return descriptor ? `${versionedUrl(url)} ${descriptor}` : versionedUrl(url);
    })
    .join(', ');
}

function defineSlide(slide) {
  return Object.freeze({
    ...slide,
    src: versionedUrl(slide.src),
    srcset: versionedSrcset(slide.srcset)
  });
}

/**
 * Interleaved 7-slide welcome hero (no consecutive duplicate campus labels):
 * Main 1 -> Lucinda 1 (L-B) -> San Isidro 1 (SI-A) -> Main 2 -> Lucinda 2 (L-H) -> Main 3 -> Lucinda 3 (L-G) -> repeat.
 * Labels display ONLY the campus name. Asset URLs include content-hash cache-busting query strings.
 */
const CAMPUSES = Object.freeze([
  defineSlide({
    id: 'main-1',
    label: 'Main Campus',
    alt: 'Tarlac State University Administration Building at Main Campus, Tarlac City',
    src: '/images/campus-main-1-1280.webp',
    srcset: '/images/campus-main-1-768.webp 768w, /images/campus-main-1-1280.webp 1280w, /images/campus-main-1-1600.webp 1600w',
    width: 1600,
    height: 1067
  }),
  defineSlide({
    id: 'lucinda-1',
    label: 'Lucinda Campus',
    alt: 'Tarlac State University Lagoon and white arched bridge at Lucinda Campus, Tarlac City',
    src: '/images/campus-lucinda-1-1280.webp',
    srcset: '/images/campus-lucinda-1-768.webp 768w, /images/campus-lucinda-1-1280.webp 1280w, /images/campus-lucinda-1-1600.webp 1600w',
    width: 1600,
    height: 1067
  }),
  defineSlide({
    id: 'san-isidro-1',
    label: 'San Isidro Campus',
    alt: 'College of Computer Studies Building exterior at Tarlac State University San Isidro Campus, Tarlac City',
    src: '/images/campus-san-isidro-1-1272.webp',
    srcset: '/images/campus-san-isidro-1-768.webp 768w, /images/campus-san-isidro-1-1272.webp 1272w',
    width: 1272,
    height: 848
  }),
  defineSlide({
    id: 'main-2',
    label: 'Main Campus',
    alt: 'Tarlac State University Ninoy Aquino Hall facade on Romulo Boulevard, Main Campus, Tarlac City',
    src: '/images/campus-main-2-1280.webp',
    srcset: '/images/campus-main-2-768.webp 768w, /images/campus-main-2-1280.webp 1280w, /images/campus-main-2-1600.webp 1600w',
    width: 1600,
    height: 1067
  }),
  defineSlide({
    id: 'lucinda-2',
    label: 'Lucinda Campus',
    alt: 'Curved glass and steel lattice exterior at Tarlac State University Lucinda Campus, Tarlac City',
    src: '/images/campus-lucinda-2-1280.webp',
    srcset: '/images/campus-lucinda-2-768.webp 768w, /images/campus-lucinda-2-1280.webp 1280w, /images/campus-lucinda-2-1600.webp 1600w',
    width: 1600,
    height: 1067
  }),
  defineSlide({
    id: 'main-3',
    label: 'Main Campus',
    alt: 'Museo-Archivo Tarlaqueno facade at Tarlac State University Main Campus, Tarlac City',
    src: '/images/campus-main-3-1280.webp',
    srcset: '/images/campus-main-3-768.webp 768w, /images/campus-main-3-1280.webp 1280w, /images/campus-main-3-1600.webp 1600w',
    width: 1600,
    height: 1067
  }),
  defineSlide({
    id: 'lucinda-3',
    label: 'Lucinda Campus',
    alt: 'Student Center Building at Tarlac State University Lucinda Campus, Tarlac City',
    src: '/images/campus-lucinda-3-960.webp',
    srcset: '/images/campus-lucinda-3-768.webp 768w, /images/campus-lucinda-3-960.webp 960w',
    width: 960,
    height: 640
  })
]);

module.exports = { CAMPUSES };
