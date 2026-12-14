export default {
  name: 'StatusTimeline',
  props: { steps: { type: Array, default: () => [] } },
  template: `
    <ol class="tline">
      <li v-for="(s, i) in steps" :key="s.key || i"
          class="tstep" :class="{ done: s.done, active: s.active, last: i === steps.length - 1 }">
        <span class="rail"><i class="node"></i><i v-if="!last" class="bar"></i></span>
        <span class="tcontent">
          <span class="tlabel">{{ s.label }}</span>
          <span v-if="s.at" class="tat">{{ s.at }}</span>
        </span>
      </li>
    </ol>
  `
}
