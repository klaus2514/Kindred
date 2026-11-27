'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Reveal } from '@/components/Reveal';

const people = [
  { name: 'Maya, 26', detail: 'Books, slow mornings & big questions', image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=700&auto=format&fit=crop&q=85', tag: 'Book lover' },
  { name: 'Aarav, 28', detail: 'Weekend trails and making playlists', image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=700&auto=format&fit=crop&q=85', tag: 'Outdoorsy' },
  { name: 'Zoya, 25', detail: 'Plant parent. Amateur ceramicist.', image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=700&auto=format&fit=crop&q=85', tag: 'Creative soul' },
];

export default function Home() {
  return <main>
    <section className="hero section-shell">
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-dot"/> DATING, WITH A LITTLE MORE MEANING</div>
        <h1>Good chemistry.<br/><em>Better</em> connection.</h1>
        <p className="hero-description">Meet people who share your kind of curious, your kind of caring, your kind of life. No pretending required.</p>
        <div className="hero-actions"><Link href="/signup" className="button">Find your people <span>↗</span></Link><a href="#how-it-works" className="text-link">Get to know us <span>↓</span></a></div>
        <div className="hero-proof"><div className="avatar-stack"><img src={people[0].image}/><img src={people[1].image}/><img src={people[2].image}/></div><div><strong>For the wonderfully real.</strong><small>Connection starts with being yourself.</small></div></div>
      </div>
      <div className="hero-art" aria-label="A preview of Kindred member profiles">
        <div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="sparkle sparkle-one">✳</div><div className="sparkle sparkle-two">✦</div>
        <motion.div className="profile-card profile-card-back" animate={{ y: [0, -9, 0], rotate: [8, 10, 8] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}><img src={people[1].image}/><div className="mini-card-info"><b>Aarav, 28</b><span>Weekend wanderer</span></div></motion.div>
        <motion.div className="profile-card profile-card-front" animate={{ y: [0, 9, 0], rotate: [-5, -3, -5] }} transition={{ duration: 5.8, repeat: Infinity, ease: 'easeInOut' }}><img src={people[0].image}/><div className="profile-overlay"><span className="profile-pill">✿ KINDRED ENERGY</span><h3>Maya, 26</h3><p>Here for the conversations that turn into hours.</p><div className="profile-tags"><span>Books</span><span>Nature</span><span>Kindness</span></div></div></motion.div>
        <motion.div className="floating-note note-top" animate={{ y: [0, -7, 0] }} transition={{ duration: 3.8, repeat: Infinity }}>♡ <span>Shared values</span></motion.div>
        <motion.div className="floating-note note-bottom" animate={{ y: [0, 7, 0] }} transition={{ duration: 4.2, repeat: Infinity }}>✦ <span>Something in common</span></motion.div>
        <div className="hero-sticker">less swiping,<br/><i>more feeling.</i></div>
      </div>
      <div className="hero-bottom-note"><span>01 / A DIFFERENT KIND OF DATING</span><span>SCROLL TO EXPLORE ↓</span></div>
    </section>

    <section className="intro-section section-shell" id="our-way">
      <Reveal><div className="section-kicker">A LITTLE LESS LIKE EVERYONE ELSE</div><h2>Because a great connection<br/>is <span>more than a profile.</span></h2><p className="section-lede">At Kindred, the little things aren't little. The way you communicate. What matters to you. How you see the world. That's where the good stuff begins.</p></Reveal>
      <div className="values-grid"><Reveal delay={.05}><article className="value-card value-peach"><div className="value-icon">✳</div><span>01 — BE YOURSELF</span><h3>No need to<br/>perform here.</h3><p>Your profile should feel like you, not a highlight reel audition.</p><div className="scribble">just you ↗</div></article></Reveal><Reveal delay={.15}><article className="value-card value-lilac"><div className="value-icon">♡</div><span>02 — FIND YOUR FIT</span><h3>More in common.<br/>More to discover.</h3><p>Shared values and everyday rhythms make room for something real.</p><div className="scribble">the good stuff ↗</div></article></Reveal><Reveal delay={.25}><article className="value-card value-blush"><div className="value-icon">☼</div><span>03 — TAKE YOUR TIME</span><h3>Good things<br/>aren't rushed.</h3><p>Meet at your pace. Start with a hello, see where it goes.</p><div className="scribble">no pressure ↗</div></article></Reveal></div>
    </section>

    <section className="how-section" id="how-it-works"><div className="section-shell how-inner"><Reveal><div className="section-kicker">THOUGHTFUL BY DESIGN</div><h2>A better way to<br/><em>meet in the middle.</em></h2></Reveal><div className="steps-grid"><Reveal><div className="step-number">01</div><h3>Show us your world.</h3><p>Build a profile around the things that make you, you — values, interests, little quirks and all.</p></Reveal><Reveal delay={.12}><div className="step-number">02</div><h3>Meet your kind of people.</h3><p>Discover people through shared interests, relationship intentions and the things that matter.</p></Reveal><Reveal delay={.24}><div className="step-number">03</div><h3>Let the good stuff happen.</h3><p>Start a conversation, find your rhythm and see what a real connection can become.</p></Reveal></div><div className="how-doodle">✳</div></div></section>

    <section className="community-section section-shell" id="communities"><div className="community-copy"><div className="section-kicker">YOUR PEOPLE ARE OUT THERE</div><h2>Find your corner<br/>of the <span>kindred</span> world.</h2><p>From slow-living enthusiasts to big-hearted bookworms, find communities that make it easier to feel at home.</p><Link href="/signup" className="button button-dark">Come find your people <span>↗</span></Link></div><div className="community-cloud"><div className="community-bubble bubble-one">🌱 <b>Slow living</b><small>Grow at your own pace</small></div><div className="community-bubble bubble-two">📚 <b>Book people</b><small>One more chapter?</small></div><div className="community-bubble bubble-three">🥾 <b>Outside, always</b><small>Take the scenic route</small></div><div className="community-bubble bubble-four">🌈 <b>Good energy</b><small>Room for everyone</small></div><div className="community-center">kindred<br/><span>communities</span></div><div className="community-star">✳</div></div></section>

    <section className="cta-section section-shell"><div className="cta-card"><div className="cta-spark cta-spark-one">✳</div><div className="cta-spark cta-spark-two">✦</div><div className="section-kicker">YOUR NEXT CHAPTER COULD START HERE</div><h2>Come as you are.<br/><em>See who you find.</em></h2><p>Find your kind of connection.</p><Link href="/signup" className="button button-light">Join Kindred <span>↗</span></Link></div></section>
    <footer className="footer section-shell"><Link href="/" className="wordmark">kindred<span>.</span></Link><span>Made for the wonderfully real.</span><div><Link href="/login">Log in</Link><a href="#our-way">Our way</a><a href="#communities">Communities</a></div><small>© 2026 Kindred. Find your kind of connection.</small></footer>
  </main>;
}
