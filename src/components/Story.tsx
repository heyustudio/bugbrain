import { useEffect, useState } from 'react';
import { assetUrl } from '../assets';
import { sfx } from '../audio/sfx';
import { Pollen, Round, Stars, StarTally } from './Controls';
import { Dialog } from './Dialog';
import '../styles/story.css';

const pages = [
  {
    title: 'The Crown Nest', art: 'crown-nest',
    alt: 'Ruby and her parents snuggle in a nest of oak leaves high above the forest.',
    line: 'At the top of the Great Oak, Ruby always slept in the middle.',
  },
  {
    title: 'The Tumble', art: 'tumble',
    alt: 'A gust tips the leaf and Ruby tumbles past sunlit branches.',
    line: 'Then one wild gust tipped their leaf. Down, down, down went Ruby!',
  },
  {
    title: 'The Forest Floor', art: 'roots',
    alt: 'Ruby lands on moss between mushrooms and looks up at a trail of green aphids.',
    line: 'Soft moss caught her. A trail of juicy aphids led all the way home.',
  },
];
const reunion = {
  title: 'Home at Last!', art: 'reunion',
  alt: 'Ruby hugs her family in the crown nest under the stars and fireflies.',
  line: 'Between two warm hugs, Ruby found her spot in the middle.',
};

type Props = {
  chapter: 'opening' | 'reunion';
  total: number;
  earned?: number;
  onClose: () => void;
};

export function Story({ chapter, total, earned, onClose }: Props) {
  const [page, setPage] = useState(0);
  const home = chapter === 'reunion';
  const panel = home ? reunion : pages[page];
  const last = home || page === pages.length - 1;

  function turn(index: number) {
    sfx.click();
    if (index === pages.length || home) onClose();
    else setPage(index);
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') turn(page + 1);
      if (e.key === 'ArrowLeft' && page > 0) turn(page - 1);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <Dialog title={panel.title} className="storybook" onClose={onClose} closeLabel={home ? 'Close' : 'Skip story'}
      cover={<div className="story-picture">
        <img key={panel.art} src={assetUrl('assets/forest/' + panel.art + '.webp')} alt={panel.alt}/>
        <Pollen/>
      </div>}>
      <p aria-live="polite">{panel.line}</p>
      <div className="story-actions">
        {home ? <>
          {earned !== undefined && <Stars count={earned}/>}
          <StarTally total={total}/>
        </> : <>
          {page > 0
            ? <Round label="Previous page" icon="back" onClick={() => turn(page - 1)}/>
            : <button className="text-action" onClick={onClose}>Skip</button>}
          <div className="story-dots" aria-label={`Page ${page + 1} of ${pages.length}`}>
            {pages.map((item, i) => <i key={item.art} className={i === page ? 'active' : ''}/>)}
          </div>
        </>}
        <Round label={home ? 'Levels' : last ? 'Climb the oak' : 'Next page'} icon={home ? 'levels' : last ? 'play' : 'next'}
          tone="green" onClick={() => turn(page + 1)}/>
      </div>
    </Dialog>
  );
}
