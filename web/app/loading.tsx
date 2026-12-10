// C. Shown while a page segment is being prepared (first visit to a dynamic page, slow data).
import { Spike } from '@/components/spike/Spike';

export default function Loading() {
  return (
    <div className="ld-screen" role="status">
      <Spike size={180} state="charge" />
      <p className="ld-screen-t" aria-hidden="true">LOADING<i>.</i><i>.</i><i>.</i></p>
      <span className="sr-only">読み込み中</span>
    </div>
  );
}
