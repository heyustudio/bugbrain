import { useEffect, useState } from 'react';
import { assetUrl } from '../assets';
import { sfx } from '../audio/sfx';
import { Round, Stars } from './Controls';
import { Dialog } from './Dialog';
import '../styles/story.css';

const pages = [
  {
    title: 'The Crown Nest', art: 'crown-nest',
    alt: 'Ruby and her parents snuggle in a nest of oak leaves high above the forest.',
  },
  {
    title: 'The Tumble', art: 'tumble',
    alt: 'A gust tips the leaf and Ruby tumbles past sunlit branches.',
  },
  {
    title: 'The Forest Floor', art: 'roots',
    alt: 'Ruby lands on moss and looks up at one tiny green aphid climbing an oak root.',
  },
];
const reunion = {
  title: 'Home at Last!', art: 'reunion',
  alt: 'Ruby hugs her family in the crown nest under the stars and fireflies.',
};

type Props = {
  chapter: 'opening' | 'reunion';
  earned?: number;
  onClose: () => void;
};

export function Story({ chapter, earned, onClose }: Props) {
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
    <Dialog title={panel.title} className="storybook" onClose={onClose} frameless>
      <div className="story-picture" aria-live="polite">
        <img key={panel.art} src={assetUrl('assets/forest/' + panel.art + '.webp')} alt={panel.alt}/>
      </div>
      {!last && <Round className="story-skip" label="Skip story" icon="skip" onClick={() => turn(pages.length)}/>}
      {page > 0 && <Round className="story-back" label="Previous page" icon="back" onClick={() => turn(page - 1)}/>}
      {!home && <div className="story-dots" role="img" aria-label={`Page ${page + 1} of ${pages.length}`}>
        {pages.map((item, i) => <i key={item.art} className={i === page ? 'active' : ''}/>)}
      </div>}
      {earned !== undefined && <Stars count={earned}/>}
      <Round className="story-next" label={home ? 'Levels' : last ? 'Climb the oak' : 'Next page'}
        icon={home ? 'levels' : last ? 'play' : 'next'} tone="green" onClick={() => turn(page + 1)}/>
    </Dialog>
  );
}
