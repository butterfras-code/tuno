import { buddyPose } from './buddy-pose.ts';
import { classicPose } from './classic-pose.ts';
import { getTheme } from '../../../shared/theme/state.ts';
import type { NoteReward, UnoPose } from '../../../shared/ui/uno-pose.ts';

// Corresponding drawing points for the seated end of the trick. Each row
// follows the path commands of its partner in sit-pretty.ts.
const down=[
 'M683 697Q662 707 657 746L662 887Q632 898 634 913Q634 922 644 923Q650 928 659 924Q683 929 687 913Q687 899 688 894L701 778Q714 735 701 718L699 707Z',
 'M636 914Q639 896 663 893Q675 864 666 811L662 755L671 790Q686 888 673 899L660 901Q644 902 636 914',
 'M687 909L688 892Q685 876 690 832L700 756L699 805Q689 879 687 909Z',
 'M646 923Q643 914 654 905M660 925Q657 916 669 908M688 894L681 892',
 'M678 607C644 652 638 709 662 750Q680 796 713 807Q727 818 735 819Q746 807 751 782Q769 793 784 756Q795 737 799 696Q797 646 776 602',
 'M660 703Q690 768 739 761L791 712Q781 753 759 774Q707 798 680 757Z',
 'M654 697Q674 641 698 659L680 674L685 662Q665 666 680 728Z',
 'M680 755Q708 777 739 766Q727 792 734 815Q710 810 695 787Z',
 'M712 789Q720 794 725 792Q723 795 725 802Q719 800 712 789',
 'M691 668L686 696L693 691L685 712Q689 738 704 753Q698 734 708 708L711 716L716 672L704 670Z',
 'M691 671L689 683Q707 689 714 692L719 675Z',
 'M791 688C793 738 758 800 757 883Q761 918 751 930L736 934L731 934Q719 938 712 932Q699 932 706 919Q708 912 722 904C733 863 731 808 718 768Q707 743 714 727L726 707Q747 704 763 687',
 'M771 761Q754 827 746 889Q744 902 735 905L721 913L720 912L723 905Q741 843 718 769Q760 772 771 761',
 'M710 921Q718 901 739 902Q748 904 749 909L744 907L735 909Q724 906 716 916L719 912Q715 915 710 921M743 879Q748 809 780 737Q750 830 750 893',
 'M731 900L739 898Q745 902 746 908Q738 904 731 900Z',
 'M718 934Q712 924 725 916M733 934Q730 923 742 917M736 934L740 933'
];
// A third drawing keeps the forearms thick as they swing through horizontal.
const bend:Record<number,string>={
 0:'M703 681Q676 710 663 755L595 766Q571 770 565 794Q561 806 572 810Q579 820 591 814Q601 818 611 801Q614 798 616 798L677 797Q702 796 705 765L716 710Z',
 1:'M567 793Q577 769 601 768Q620 767 636 764L661 759L638 773Q608 772 589 781L592 777Q575 782 567 793',
 2:'M614 797L609 785Q637 789 671 781L696 754L689 789Q681 798 614 797Z',
 3:'M572 810Q571 800 582 794M590 814Q587 803 597 798M616 798L612 789',
 11:'M805 666C818 695 795 754 780 779Q775 802 746 809L680 836L669 858Q661 865 650 861Q638 862 633 852Q624 846 631 833C643 801 656 797 669 793Q708 772 738 763L752 701Q758 674 780 670',
 12:'M797 706Q776 771 750 790Q738 799 694 814L665 830L682 833L746 807Q773 802 784 766Q798 727 797 706',
 13:'M634 832Q650 800 672 795Q706 779 738 767L732 775L695 796Q660 804 652 819L657 808Q646 817 634 832M752 721Q758 676 781 672Q762 690 757 726',
 14:'M678 834L666 820Q668 843 650 858Q667 867 678 834Z',
 15:'M634 852Q634 842 646 831M650 860Q645 850 658 837M680 836L676 829'
};
const numbers=/-?\d+(?:\.\d+)?/g;
const smooth=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

function outline(path:SVGPathElement,index:number){
 const target=path.getAttribute('d')!;
 const a=down[index]!.match(numbers)!.map(Number);
 const b=target.match(numbers)!.map(Number);
 const commands=target.split(numbers);
 if(commands.join('').replaceAll(' ','')!==down[index]!.replace(numbers,'').replaceAll(' ','')||a.length!==b.length)throw Error('Unmatched Uno path '+index);
 const middle=bend[index]?.match(numbers)!.map(Number);
 if(middle&&middle.length!==a.length)throw Error('Unmatched elbow drawing '+index);
 return (t:number)=>{
   let d=commands[0]!;
   for(let i=0;i<a.length;i++){
     const correction=middle?4*t*(1-t)*(middle[i]!-(a[i]!+b[i]!)/2):0;
     d+=(mix(a[i]!,b[i]!,t)+correction).toFixed(2)+' '+commands[i+1];
   }
   path.setAttribute('d',d);
 };
}
// Classic bites at the bone pivot. Storybook bites eight units below.
const biteOffset = (classic: boolean) => classic ? 0 : 8;

export function expectantMotion(part:(name:string)=>SVGElement,stage:HTMLElement,reduced:MediaQueryList){
 const head=part('head'), collar=part('collar');
 const raised=stage.querySelector<SVGElement>('.raised')!;
 const paths=Array.from(raised.querySelectorAll('path')).map(outline);
 part('body').remove();
 part('forelegs').remove();
 const far=raised.querySelector<SVGElement>('.high-paw')!, near=raised.querySelector<SVGElement>('.near-paw')!;
 const treat=head.querySelector<SVGElement>('.treat')!;
 treat.insertAdjacentHTML('beforebegin',`
 <g class="bite">
  <path class="inside" fill="#351a20" stroke="#160f13" stroke-width="2.5"/>
  <g class="chin">
   <path d="M637 575Q646 590 694 592Q684 606 658 602Q638 599 637 575Z" fill="url(#expectant-grey)" stroke="#190f13" stroke-width="2.5"/>
   <path d="M645 580Q659 573 679 593L650 591Z" fill="#cd7165"/>
  </g>
 </g>`);
 const bite=head.querySelector<SVGElement>('.bite')!,chin=bite.querySelector<SVGElement>('.chin')!,inside=bite.querySelector<SVGElement>('.inside')!;

 let friend: ReturnType<typeof buddyPose> | undefined;
 let rig: ReturnType<typeof classicPose> | undefined;
 let treatPhase=-1;
 const eyes=[...part('near-eye').querySelectorAll('ellipse'), ...part('far-eye').querySelectorAll('ellipse')];
 let paintedGaze=0;
 let source: DOMPoint | undefined;
 let previewContact: DOMPoint | undefined;
 let lift=0, pitch=-9, opening=0, gaze=0, smile=0, frame=0, previous=-1;
 function draw(t:number,angle:number,opening:number,flight:number,screen?:DOMPoint){
   treatPhase=flight;
   const classic = getTheme()==='classic';
   const id = stage.dataset.buddy;
   if(friend && (id!==friend.id || classic!==friend.flat)){
     friend.remove();
     previewContact=undefined;
     friend=undefined;
   }
   if (id==='Percy'||id==='Trooper'||id==='Daisy'||id==='Ollie') {
     rig?.select(false);
     friend ??= buddyPose(id,classic,head,treat,mouth(),reduced);
     friend.draw(t,angle,opening,smile,gaze,flight);
   } else if (classic) {
     rig ??= classicPose(head,treat);
     rig.select(true);
     rig.draw(t,angle,opening,smile,gaze);
   } else {
     rig?.select(false);
     if(t!==previous){
       paths.forEach((paint,i)=>paint(i<4?smooth((t-.04)/.89):i>=11?smooth((t-.11)/.89):t));
       far.setAttribute('transform','rotate('+6*t+' 693 685)');
       near.setAttribute('transform','rotate('+7*t+' 801 674)');
       previous=t;
     }
     const move='translate('+39*t+' '+(-42*t)+')';
     collar.setAttribute('transform',move);
     head.setAttribute('transform',move+' rotate('+angle+' 729 634)');
     bite.style.display=opening>0?'':'none';
     if(opening>0){
       const turn=-opening*38;
       chin.setAttribute('transform','rotate('+turn+' 694 591)');
       const r=turn*Math.PI/180;
       const x=694-57*Math.cos(r)+16*Math.sin(r),y=591-57*Math.sin(r)-16*Math.cos(r);
       inside.setAttribute('d','M637 575Q644 566 660 580Q677 590 696 591Q'+(x+22)+' '+(y+4)+' '+x+' '+y+'Z');
     }
   }
   if(!classic && gaze!==paintedGaze){
     for(const eye of eyes) eye.setAttribute('transform','translate('+(-2*gaze)+' '+(-1.6*gaze)+')');
     paintedGaze=gaze;
   }
   treat.style.display=flight<0?'none':'';
   if(flight>=0){
     const u=1-flight;
     const landing=biteOffset(classic);
     if(source){
       // Source measured once in muzzle coordinates. Finish inside the open jaw.
       const arc=landing*flight-4*u*flight*(classic?56:95);
       if(screen && u>0){
         const parent=(treat.parentNode as SVGGraphicsElement).getScreenCTM();
         if(parent){
           const point=screen.matrixTransform(parent.inverse());
           source=new DOMPoint(649+(point.x-649)/u,577+(point.y-577-arc)/u);
         }
       }
       const x=(source.x-649)*u, y=(source.y-577)*u+arc;
       treat.setAttribute('transform','translate('+x+' '+y+') rotate('+(-24*u)+' 649 577)');
       return;
     }
     const height=8+(landing-8)*flight+96*u-44*4*u*flight+22*smooth((flight-.38)/.42);
     treat.setAttribute('transform','translate('+(-232*u*(1+flight*.7))+' '+(height-22*smooth((flight-.78)/.22))+') rotate('+(-26*u)+' 649 577)');
   }
 }
 function play(value:UnoPose,instant=false,reward?:NoteReward,elapsed=0,handoff?:DOMPoint){
   cancelAnimationFrame(frame);
   const listening=value==='wag' && stage.dataset.buddy==='Ollie';
   const catching=value==='catch';
   const to=listening ? .52 : Number(value==='beg'||catching);
   const from=lift,startPitch=pitch,startJaw=opening,startGaze=gaze,startSmile=smile;
   const endPitch=to?9:value==='wag'?-4:value==='happy'?-13:-9;
   const duration=reward?reward.duration*.62:Math.max(150,Math.abs(from-to)*(to?460:390));
   const delay=!reward && from<.98?duration:0;
   const end=reward?.duration ?? (catching?delay+740:duration);
   source=undefined;
   if(reward?.marker && !reduced.matches && stage.checkVisibility()){
     const matrix=(treat.parentNode as SVGGraphicsElement).getScreenCTM();
     const box=reward.marker.getBoundingClientRect();
     if(matrix && box.width) source=new DOMPoint(box.left+box.width/2,box.top+box.height/2).matrixTransform(matrix.inverse());
   }
   // The external preview toy measures its endpoint only once. Evaluate the
   // moving cat at interception, then restore the launch frame before paint.
   previewContact=undefined;
   if(catching && reward && !reward.marker && friend?.id==='Ollie'){
     friend.draw(1,9,1,0,1,1);
     previewContact=mouth().matrixTransform((head as SVGGraphicsElement).transform.baseVal.getItem(0).matrix);
   }
   // Practice leaves the final 117 ms for the bite and follow-through.
   const contact=reward ? reward.duration*(reward.marker ? .74 : 1) : 450;
   const start=performance.now()-elapsed;
   function animate(now:number){
     const time=reduced.matches||instant?end:Math.min(end,Math.max(0,now-start));
     const p=time/duration;
     // Shoulders move back before the wrists leave the ground. Never
     // extrapolate the seated outlines forward during anticipation.
     lift=mix(from,to,smooth(p));
     pitch=mix(startPitch,endPitch,smooth(p*(to?1.22:1)));
     opening=startJaw*(1-smooth(time/120));
     smile=mix(startSmile,Number(value==='happy'),smooth(time/150));
     gaze=startGaze*(1-smooth(time/140));
     let flight=-1;
     if(catching && time>=delay){
       const ms=time-delay;
       const approach=ms/contact;
       const close=smooth((ms-contact)/(reward?90:110));
       const attention=smooth(approach/.55);
       gaze=mix(gaze,1,attention)*(1-close);
       if(!reward || reward.marker) pitch+=5*attention-8*close+3*smooth((ms-contact-90)/180);
       opening=mix(opening,1,smooth((approach-.25)/.58))-.77*close;
       flight=Math.min(1,approach);
     }
     draw(lift,pitch,opening,flight,handoff);
     handoff=undefined;
     if(time<end)frame=requestAnimationFrame(animate);
   }
   animate(start+elapsed);
 }
 function redraw(){
   // The two viewBoxes have different scales. Rebase the remaining arc
   // at the visible bone on a theme change, without restarting the clock.
   const f=treatPhase;
   const matrix=source && f>=0 && f<1 && stage.checkVisibility()
     ? (treat as SVGGraphicsElement).getScreenCTM() : null;
   draw(lift,pitch,opening,f,matrix ? new DOMPoint(649,577).matrixTransform(matrix) : undefined);
 }
 function mouth() {
   if(previewContact) return previewContact.matrixTransform((head as SVGGraphicsElement).transform.baseVal.getItem(0).matrix.inverse());
   return new DOMPoint(649,577+biteOffset(getTheme()==='classic'));
 }
 return {play, redraw, mouth,
   /** Tips the head of a drawing that bends its own neck. False when this one does not. */
   lean(degrees:number){friend?.lean?.(degrees);return Boolean(friend?.lean)},
    dispose(){cancelAnimationFrame(frame);friend?.remove()}};
}
