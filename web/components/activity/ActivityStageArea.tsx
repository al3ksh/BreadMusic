import { Component, createRef, type ReactNode } from 'react';

type Props = { panelOpen: boolean; children: ReactNode };
type Place = { element: HTMLElement; box: DOMRect };
type Places = { cover: Place | null; text: Place | null };

/**
 * Where the player, karaoke and the game stand. In a smaller window an opening panel rearranges the
 * player at once, and the cover and the words travel from their old places to the new ones. A class,
 * because only getSnapshotBeforeUpdate sees the layout as it was.
 */
export class ActivityStageArea extends Component<Props> {
  private readonly area = createRef<HTMLDivElement>();
  private moves: Animation[] = [];

  getSnapshotBeforeUpdate(previous: Props) {
    return previous.panelOpen === this.props.panelOpen ? null : this.places();
  }

  componentDidUpdate(_props: Props, _state: unknown, before: Places | null) {
    if (!before) return;
    for (const move of this.moves) move.cancel();
    this.moves = [];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Karaoke has a transition of its own.
    if (document.documentElement.classList.contains('activity-vt-karaoke')) return;
    const after = this.places();
    this.travel(before.cover, after.cover, true);
    this.travel(before.text, after.text, false);
  }

  private places(): Places {
    const place = (selector: string) => {
      const element = this.area.current?.querySelector<HTMLElement>(selector);
      return element ? { element, box: element.getBoundingClientRect() } : null;
    };
    return {
      cover: place('.activity-track-art, .activity-karaoke-art'),
      text: place('.activity-player-main, .activity-karaoke-text'),
    };
  }

  private travel(from: Place | null, to: Place | null, resize: boolean) {
    if (!from || !to || from.element !== to.element || !from.box.width || !to.box.width) return;
    const x = from.box.left - to.box.left;
    const y = from.box.top - to.box.top;
    const scale = resize ? from.box.width / to.box.width : 1;
    if (Math.abs(x) < 1 && Math.abs(y) < 1 && Math.abs(scale - 1) < 0.01) return;
    // Words that go from beside the cover to under it would cross it on the way.
    const crossing = !resize && Math.abs(x) > 40 && Math.abs(y) > 40;
    this.moves.push(to.element.animate(
      crossing
        ? [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }]
        : [{ transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transformOrigin: '0 0', transform: 'none' }],
      { duration: crossing ? 260 : 360, delay: crossing ? 100 : 0, fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    ));
  }

  render() {
    return <div ref={this.area} className="activity-stage-area">{this.props.children}</div>;
  }
}
